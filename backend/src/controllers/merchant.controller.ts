import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as merchantService from '../services/merchant.service';
import * as auditService from '../services/audit.service';

export async function getMerchant(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await merchantService.getMerchantDetails(req.auth!.merchantId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateMerchant(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await merchantService.updateMerchantDetails(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function rotateWebhookSecret(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await merchantService.rotateWebhookSecret(
      req.auth!.merchantId,
      req.auth!.userId
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listMembers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await merchantService.listMerchantMembers(req.auth!.merchantId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function addMember(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await merchantService.addMerchantMember(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await merchantService.updateMerchantMemberRole(
      req.auth!.merchantId,
      req.auth!.userId,
      req.auth!.role,
      String(req.params.memberId),
      req.body.role
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await merchantService.removeMerchantMember(
      req.auth!.merchantId,
      req.auth!.userId,
      String(req.params.memberId)
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getAuditLogs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await auditService.listAuditLogs(req.auth!.merchantId, {
      page: req.query.page,
      limit: req.query.limit,
      resourceType: req.query.resourceType as string | undefined,
      action: req.query.action as string | undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

