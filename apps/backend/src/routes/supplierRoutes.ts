import { Router } from 'express';
import {
  createSupplierController,
  type SupplierConfigResolver,
} from '../controllers/supplierController';

export function createSupplierRouter(resolveConfig?: SupplierConfigResolver): Router {
  const router = Router();

  router.get('/supplierA/hotels', createSupplierController('Supplier A', resolveConfig));
  router.get('/supplierB/hotels', createSupplierController('Supplier B', resolveConfig));

  return router;
}

