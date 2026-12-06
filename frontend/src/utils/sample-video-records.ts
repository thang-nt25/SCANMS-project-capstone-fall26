/** Read-only compatibility for older sample records that predate media assets. */
export function mergeSampleVideoRecords(assets: any[], samples: any[]) {
  const merged = [...assets];
  for (const sample of samples) {
    if (!sample.videoSubmittedAt || !sample.videoUrl || !sample.product?.id) continue;
    const linked = [...assets, ...(sample.videoAssets || [])].some(asset =>
      asset.sampleRequestId === sample.id || (asset.urlOrContent === sample.videoUrl &&
        (asset.productId || asset.product?.id) === sample.product.id &&
        (asset.collaboratorId || asset.collaborator?.id) === (sample.collaboratorId || sample.collaborator?.id)));
    if (linked) continue;
    merged.push({ id:`sample-record:${sample.id}`, sampleRequestId:sample.id, productId:sample.product.id,
      product:sample.product, collaborator:sample.collaborator, collaboratorId:sample.collaboratorId,
      title:sample.videoTitle || `Video mẫu · ${sample.product.title}`, urlOrContent:sample.videoUrl,
      createdAt:sample.videoSubmittedAt, assetType:'VIDEO', status:'SAMPLE_RECORD', isFeatured:false,
      sampleStatus:sample.status, legacySample:true,
      timelineWarning:Date.parse(sample.videoSubmittedAt)<Date.parse(sample.createdAt) ||
        (sample.receivedAt && Date.parse(sample.receivedAt)<Date.parse(sample.createdAt)),
    });
  }
  return merged;
}
