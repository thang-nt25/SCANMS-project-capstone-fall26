import { z } from "zod";
import { queryClient } from "./query-client";
import { api } from "./api";
import {
  ProductSchema,
  StoreSchema,
  OrderSchema,
  CooperationSchema,
  DealSchema,
  ExceptionQueueSchema,
  ConversationSchema,
  MessageSchema,
  UserSchema,
  PaginationSchema,
  type Role,
  type Product,
  type Page,
  type Order,
} from "../types/contracts";

const query = (params: Record<string, string | number | undefined>) => {
  const values = Object.entries(params).filter(
    (entry): entry is [string, string | number] =>
      entry[1] !== undefined && entry[1] !== "",
  );
  return values.length
    ? `?${values.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("&")}`
    : "";
};
export async function products(
  role: Role,
  page: number,
  search: string,
  storeId?: string,
  signal?: AbortSignal,
  filters?: { category?: string; sortBy?: string; anonymous?: boolean; limit?: number; scope?: "chat-share" },
): Promise<Page<Product>> {
  const path =
    role === "CUSTOMER" || role === "COLLABORATOR"
      ? "/public/products"
      : "/products";
  const categoryNames = [...new Set(filters?.category?.split("|").filter(Boolean) ?? [])];
  if (path === "/public/products" && categoryNames.length > 1) {
    const groups = await Promise.all(categoryNames.map(async category => {
      const items: Product[] = [];
      for (let next = 1; ; next++) {
        const result = await products(role, next, search, storeId, signal, { ...filters, category, limit: 48 });
        items.push(...result.items);
        if (next >= result.totalPages || !result.items.length) return items;
      }
    }));
    const items = [...new Map(groups.flat().map(item => [item.id, item])).values()];
    const limit = filters?.limit ?? 20;
    return { items: items.slice((page - 1) * limit, page * limit), page, total: items.length, totalPages: Math.max(1, Math.ceil(items.length / limit)) };
  }
  const response = await api.request(
    path + query({ page, limit: filters?.limit ?? 20, search, storeId, category: filters?.category,
      ...(path === "/public/products" ? { sortBy: filters?.sortBy } : { scope: filters?.scope }) }),
    { signal, anonymous: path === "/public/products" && filters?.anonymous },
  );
  const parsed = z
    .object({ items: z.array(ProductSchema), pagination: PaginationSchema })
    .safeParse(response);
  if (!parsed.success) {
    if (__DEV__) console.warn("Product contract mismatch", parsed.error.issues.map(issue => `${issue.path.join(".")}: ${issue.code}`).join(", "));
    throw parsed.error;
  }
  const data = parsed.data;
  return { items: data.items, ...data.pagination };
}
export async function productDetail(id: string, signal?: AbortSignal, anonymous = false) {
  return z
    .object({
      product: ProductSchema,
      store: StoreSchema,
      reviews: z
        .object({
          averageRating: z.number().nullable(),
          totalReviews: z.number(),
          items: z.array(
            z.object({
              id: z.string(),
              customerName: z.string(),
              rating: z.number(),
              comment: z.string(),
              images: z.array(z.string()),
              isVerifiedBuyer: z.boolean(),
              reply: z.object({ comment: z.string() }).nullish(),
            }),
          ),
        })
        .optional(),
    })
    .parse(
      await api.request(`/public/products/${encodeURIComponent(id)}/landing`, {
        signal,
        anonymous,
      }),
    );
}
export async function orders(
  role: Role,
  page: number,
  search: string,
  storeId?: string,
  signal?: AbortSignal,
  status?: string,
): Promise<Page<Order>> {
  if (role === "CUSTOMER" || role === "COLLABORATOR") {
    const result = z
      .object({ orders: z.array(OrderSchema), total: z.number() })
      .parse(
        await api.request("/customer/orders" + query({ search, status }), {
          signal,
        }),
      );
    // Customer endpoint currently returns a complete collection, not server pagination.
    return {
      items: result.orders.slice((page - 1) * 10, page * 10),
      page,
      total: result.total,
      totalPages: Math.ceil(result.total / 10),
    };
  }
  const result = z
    .object({ items: z.array(OrderSchema), pagination: PaginationSchema })
    .parse(
      await api.request(
        "/orders/my-store" +
          query({ page, limit: 10, search, storeId, status }),
        { signal },
      ),
    );
  return { items: result.items, ...result.pagination };
}
export const stores = async () =>
  z.array(StoreSchema).parse(await api.request("/public/products/stores"));
export const publicStores = async (signal?: AbortSignal) =>
  z.array(StoreSchema).parse(await api.request("/public/products/stores", { signal, anonymous: true }));
export const conversations = async (signal?: AbortSignal) =>
  z
    .array(ConversationSchema)
    .parse(await api.request("/chat/conversations", { signal }));
export const messages = async (
  id: string,
  cursor?: string,
  signal?: AbortSignal,
) =>
  z
    .array(MessageSchema)
    .parse(
      await api.request(
        `/chat/conversations/${id}/messages` + query({ take: 30, cursor }),
        { signal },
      ),
    );
export async function openConversation(userId: string, body: {
  storeId?: string;
  collaboratorId?: string;
  asCustomer?: boolean;
}) {
  const created = await api.request("/chat/conversations", { method: "POST", body });
  const { id } = z.object({ id: z.string() }).parse(created);
  const queryKey = [userId, "conversations"];
  const cached = queryClient.getQueryData<Awaited<ReturnType<typeof conversations>>>(queryKey);
  const existing = cached?.find((item) => item.id === id);
  if (existing) return existing;
  // The POST already returns participants. Fetch the list only for older API responses.
  const detail = ConversationSchema.omit({ chatMessages: true }).safeParse(created);
  if (detail.success) return detail.data;
  const row = (await queryClient.fetchQuery({ queryKey, queryFn: ({ signal }) => conversations(signal) })).find((item) => item.id === id);
  if (!row) throw new Error("Đã tạo hội thoại. Hãy làm mới danh sách tin nhắn để mở.");
  return row;
}
export async function cooperations(
  role: Role,
  storeId?: string,
  signal?: AbortSignal,
) {
  if (role === "COLLABORATOR")
    return z
      .array(CooperationSchema)
      .parse(
        await api.request("/store-collaborators/my-invitations", { signal }),
      );
  const result = z
    .object({
      members: z.array(CooperationSchema),
      pendingRequests: z.array(CooperationSchema),
      closedRelations: z.array(CooperationSchema).default([]),
    })
    .parse(
      await api.request("/store-collaborators/shop" + query({ storeId }), {
        signal,
      }),
    );
  return [...result.pendingRequests, ...result.members, ...result.closedRelations];
}
export async function deals(role: Role, signal?: AbortSignal) {
  return z
    .array(DealSchema)
    .parse(
      await api.request(
        role === "COLLABORATOR"
          ? "/affiliate-deals/mine"
          : "/affiliate-deals/shop",
        { signal },
      ),
    );
}

export const exceptions = async (signal?: AbortSignal, tab?: string) =>
  ExceptionQueueSchema.parse(
    await api.request("/affiliate-deals/exceptions" + query({ tab }), { signal }),
  ).items;
export const dealState = async (id: string) =>
  z
    .object({
      id: z.string(),
      status: z.string(),
      initiatorRole: z.string(),
      closedAt: z.string().nullish(),
      exceptionNote: z.string().nullish(),
      shortUrl: z.string().nullish(),
      vipVoucherCode: z.string().nullish(),
      approvedCommissionRate: z.union([z.number(), z.string()]).nullish(),
    })
    .parse(await api.request(`/affiliate-deals/${id}`));
export const moderation = async (status: string, signal?: AbortSignal) =>
  z
    .object({ items: z.array(ProductSchema) })
    .parse(
      await api.request("/products/moderation" + query({ status }), { signal }),
    ).items.sort((a, b) => (Date.parse(b.submittedAt || b.createdAt || "") || 0) - (Date.parse(a.submittedAt || a.createdAt || "") || 0) || b.id.localeCompare(a.id));
export const users = async (signal?: AbortSignal) =>
  z.array(UserSchema).parse(await api.request("/users", { signal }));
export type KocRecommendationFilters = {
  mode?: "ALL" | "PERFORMANCE" | "COLD_START";
  category?: string;
  search?: string;
  priceRange?: "UNDER_200K" | "FROM_200K_TO_500K" | "FROM_500K_TO_1M" | "OVER_1M";
  minTier?: "BRONZE" | "SILVER" | "GOLD" | "DIAMOND";
  minConversionRate?: number;
  limit?: number;
};
export const recommendKocs = async (
  productId: string | undefined,
  filters: KocRecommendationFilters,
  signal?: AbortSignal,
) =>
  z
    .object({
      totalKolsScanned: z.number().optional(),
      summaryCounts: z.object({
        performanceCount: z.number(),
        coldStartCount: z.number(),
      }).optional(),
      recommendedKols: z.array(
        z.object({
          collaboratorId: z.string(),
          fullName: z.string(),
          avatarUrl: z.string().nullish(),
          bio: z.string().optional(),
          matchedCategory: z.string().optional(),
          specialtyCategories: z.array(z.string()).optional(),
          categoryMatchSource: z.enum(["SALES", "PROFILE", "NONE"]).optional(),
          scoringMode: z.enum(["PERFORMANCE", "COLD_START"]).optional(),
          email: z.string().nullish(),
          cooperationId: z.string().optional(),
          cooperationStatus: z.string().optional(),
          requestedByKol: z.boolean().optional(),
          matchScore: z.number(),
          aiReasoning: z.string(),
          tierName: z.string().optional(),
          keyStrengths: z.array(z.string()).optional(),
          socialChannels: z.array(z.object({
            platform: z.string(),
            followerCount: z.number(),
            isPrimary: z.boolean(),
          })).optional(),
          scoreBreakdown: z.record(z.string(), z.unknown()).optional(),
          lifetimeStats: z.object({
            conversionRate: z.number().optional(),
            primaryCategory: z.string().optional(),
            totalOrders: z.number().optional(),
            totalClicks: z.number().optional(),
            avgSellingPrice: z.number().optional(),
          }).optional(),
        }),
      ),
    })
    .parse(
      await api.request((productId ? `/ai/recommend-kols/${productId}` : "/ai/recommend-kols") + query(filters), {
        signal,
        timeout: 95000,
      }),
    );
