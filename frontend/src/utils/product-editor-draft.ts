export function productEditorDraftKey(userId?:string, storeId?:string, productId?:string) {
  return userId && storeId ? `scanms:product-draft:v1:${userId}:${storeId}:${productId || 'new'}` : null;
}

/** Drafts are local, scoped to the signed-in account and receiving store, never a submitted product. */
export function readProductEditorDraft<T extends Record<string,unknown>>(storage:Pick<Storage,'getItem'>, key:string|null, shape:T):{savedAt:string;value:T}|null {
  if(!key)return null;
  try {
    const draft=JSON.parse(storage.getItem(key)||'null');
    if(draft?.version!==1||!Number.isFinite(Date.parse(draft.savedAt))||!draft.value||typeof draft.value!=='object')return null;
    // Older drafts predate OCR provenance; preserve their entered product data.
    for (const field of ['labelReadText','labelReadImage','labelReadName','labelReviewNote']) {
      if (field in shape && draft.value[field] === undefined) draft.value[field] = '';
    }
    for(const [field,current] of Object.entries(shape)) {
      const value=draft.value[field];
      if(Array.isArray(current)) {
        if(!Array.isArray(value)||value.length>100)return null;
        if(field==='formVariants') {
          if(value.some((v:unknown)=>!v||typeof v!=='object'||typeof (v as any).sku!=='string'||typeof (v as any).name!=='string'||typeof (v as any).imageUrl!=='string'))return null;
        } else if(value.some((v:unknown)=>typeof v!=='string'))return null;
      } else if(typeof current==='boolean') {if(typeof value!=='boolean')return null;}
      else if(/^(?:formPrice|formFloorPrice|formStock|formPackageWeight|formPackageLength|formPackageWidth|formPackageHeight|formSampleQuota)$/.test(field)) {
        if(value!==''&&(typeof value!=='number'||!Number.isFinite(value)))return null;
      } else if(typeof value!=='string')return null;
    }
    // Ignore unexpected fields from old versions instead of assigning arbitrary state.
    return {savedAt:draft.savedAt,value:Object.fromEntries(Object.keys(shape).map(field=>[field,draft.value[field]])) as T};
  } catch {return null;}
}
