import { MerchantRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';
import { generateRandomToken, hashPassword } from '../utils/crypto';
import { recordAuditLog } from './audit.service';

export async function getMerchantDetails(merchantId: string) {
  const merchant = await prisma.merchant.findUnique({
    where: { id: merchantId },
    select: {
      id: true,
      businessName: true,
      slug: true,
      businessEmail: true,
      website: true,
      defaultCurrency: true,
      webhookUrl: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!merchant) {
    throw new NotFoundError('Merchant not found');
  }

  return merchant;
}

export async function updateMerchantDetails(
  merchantId: string,
  userId: string,
  data: {
    businessName?: string;
    businessEmail?: string;
    website?: string | null;
    defaultCurrency?: string;
    webhookUrl?: string | null;
  }
) {
  const updated = await prisma.merchant.update({
    where: { id: merchantId },
    data: {
      ...(data.businessName !== undefined ? { businessName: data.businessName } : {}),
      ...(data.businessEmail !== undefined ? { businessEmail: data.businessEmail } : {}),
      ...(data.website !== undefined ? { website: data.website || null } : {}),
      ...(data.defaultCurrency !== undefined ? { defaultCurrency: data.defaultCurrency } : {}),
      ...(data.webhookUrl !== undefined ? { webhookUrl: data.webhookUrl || null } : {}),
    },
    select: {
      id: true,
      businessName: true,
      slug: true,
      businessEmail: true,
      website: true,
      defaultCurrency: true,
      webhookUrl: true,
      isActive: true,
      updatedAt: true,
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'MERCHANT_UPDATED',
    resourceType: 'Merchant',
    resourceId: merchantId,
    details: data,
  });

  return updated;
}

export async function rotateWebhookSecret(merchantId: string, userId: string) {
  const webhookSecret = `whsec_${generateRandomToken(24)}`;
  const updated = await prisma.merchant.update({
    where: { id: merchantId },
    data: { webhookSecret },
    select: { id: true, webhookSecret: true, updatedAt: true },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'WEBHOOK_SECRET_ROTATED',
    resourceType: 'Merchant',
    resourceId: merchantId,
  });

  return updated;
}

export async function listMerchantMembers(merchantId: string) {
  return prisma.merchantUser.findMany({
    where: { merchantId },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          isActive: true,
          lastLoginAt: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

export async function addMerchantMember(
  merchantId: string,
  actorUserId: string,
  input: {
    fullName: string;
    email: string;
    password?: string;
    role: MerchantRole;
  }
) {
  return prisma.$transaction(async (tx) => {
    let user = await tx.user.findUnique({ where: { email: input.email } });

    if (!user) {
      if (!input.password) {
        throw new BadRequestError(
          'Password is required when creating a new user account',
          'PASSWORD_REQUIRED'
        );
      }
      const passwordHash = await hashPassword(input.password);
      user = await tx.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          passwordHash,
        },
      });
    }

    const existingMembership = await tx.merchantUser.findUnique({
      where: {
        merchantId_userId: { merchantId, userId: user.id },
      },
    });

    if (existingMembership) {
      throw new ConflictError('User is already a member of this merchant', 'MEMBER_EXISTS');
    }

    const membership = await tx.merchantUser.create({
      data: {
        merchantId,
        userId: user.id,
        role: input.role,
      },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, isActive: true, lastLoginAt: true },
        },
      },
    });

    await recordAuditLog(
      {
        merchantId,
        userId: actorUserId,
        action: 'MEMBER_ADDED',
        resourceType: 'MerchantUser',
        resourceId: membership.id,
        details: { addedUserEmail: user.email, role: input.role },
      },
      tx
    );

    return membership;
  });
}

export async function updateMerchantMemberRole(
  merchantId: string,
  actorUserId: string,
  actorRole: MerchantRole,
  memberId: string,
  newRole: MerchantRole
) {
  const member = await prisma.merchantUser.findFirst({
    where: { id: memberId, merchantId },
  });

  if (!member) {
    throw new NotFoundError('Team member not found');
  }

  if (member.role === MerchantRole.OWNER) {
    throw new ForbiddenError('Cannot modify the role of the merchant owner');
  }

  if (newRole === MerchantRole.ADMIN && actorRole !== MerchantRole.OWNER) {
    throw new ForbiddenError('Only the merchant owner can assign ADMIN role');
  }

  const updated = await prisma.merchantUser.update({
    where: { id: member.id },
    data: { role: newRole },
    include: {
      user: {
        select: { id: true, fullName: true, email: true, isActive: true, lastLoginAt: true },
      },
    },
  });

  await recordAuditLog({
    merchantId,
    userId: actorUserId,
    action: 'MEMBER_ROLE_UPDATED',
    resourceType: 'MerchantUser',
    resourceId: member.id,
    details: { previousRole: member.role, newRole },
  });

  return updated;
}

export async function removeMerchantMember(
  merchantId: string,
  actorUserId: string,
  memberId: string
) {
  const member = await prisma.merchantUser.findFirst({
    where: { id: memberId, merchantId },
  });

  if (!member) {
    throw new NotFoundError('Team member not found');
  }

  if (member.role === MerchantRole.OWNER) {
    throw new ForbiddenError('Cannot remove the merchant owner');
  }

  if (member.userId === actorUserId) {
    throw new BadRequestError('Cannot remove yourself from the merchant');
  }

  await prisma.merchantUser.delete({ where: { id: member.id } });

  await recordAuditLog({
    merchantId,
    userId: actorUserId,
    action: 'MEMBER_REMOVED',
    resourceType: 'MerchantUser',
    resourceId: member.id,
  });

  return { removed: true };
}



