import { Router } from 'express';
import {
  getWallet,
  getWalletTransactions,
  listInventory,
  listMarketplace,
  placeFromInventory,
  purchaseMarketplaceItem,
} from '../controllers/economyController';
import {
  expandWorld,
  getWorld,
  removeWorldObject,
  updateWorldLayout,
} from '../controllers/worldController';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  placeInventorySchema,
  purchaseSchema,
  updateWorldLayoutSchema,
} from '../validators/schemas';

export const walletRouter = Router();
walletRouter.use(requireAuth);
walletRouter.get('/', getWallet);
walletRouter.get('/transactions', getWalletTransactions);

export const marketplaceRouter = Router();
marketplaceRouter.use(requireAuth);
marketplaceRouter.get('/', listMarketplace);
marketplaceRouter.post('/purchase', validateBody(purchaseSchema), purchaseMarketplaceItem);

export const inventoryRouter = Router();
inventoryRouter.use(requireAuth);
inventoryRouter.get('/', listInventory);
inventoryRouter.post('/:id/place', validateBody(placeInventorySchema), placeFromInventory);

export const worldRouter = Router();
worldRouter.use(requireAuth);
worldRouter.get('/', getWorld);
worldRouter.patch('/layout', validateBody(updateWorldLayoutSchema), updateWorldLayout);
worldRouter.delete('/objects/:objectId', removeWorldObject);
worldRouter.post('/expand', expandWorld);
