import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as customerService from '../services/customer.service';

export async function listCustomers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await customerService.listCustomers(req.auth!.merchantId, req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await customerService.getCustomerById(req.auth!.merchantId, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await customerService.createCustomer(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await customerService.updateCustomer(
      req.auth!.merchantId,
      req.auth!.userId,
      String(req.params.id),
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

