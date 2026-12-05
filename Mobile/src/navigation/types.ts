import type { Product, Order, Conversation } from "../types/contracts";
import type { BusinessParams } from "../features/workspace/policy";
import type { CartItem } from "../features/customer/customer-contracts";
export type RootStackParams = {
  Workspace: undefined;
  AccountSettings: undefined;
  Business: BusinessParams;
  Conversations: undefined;
  VipExceptions: undefined;
  ProductDetail: { product: Product; purchase?: "BUY_NOW" | "CART"; shopping?: boolean };
  Checkout: { product: Product; variantId?: string; quantity: number } | { cartItems: CartItem[] };
  ProductEditor: undefined;
  OrderDetail:
    | { order: Order; publicOrderCode?: never }
    | { publicOrderCode: string; order?: never };
  Chat: { conversation: Conversation };
  Deals: { dealId?: string; storeId?: string; collaboratorId?: string } | undefined;
  DealEditor:
    | { product?: Product; products?: Product[]; collaboratorId?: string; collaboratorName?: string; collaboratorEmail?: string; collaboratorAvatar?: string; storeId?: string }
    | undefined;
  AiMatching: { product?: Product };
  ProductReview: { product: Product };
};
