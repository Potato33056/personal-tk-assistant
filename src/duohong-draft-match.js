import {
  describeEntryPhoto, duohongOrderImage, entryModelCandidates, matchEntryDesigns, matchEntryMaterials,
  materialDraftName, productionDraft, recordedMaterialReferences
} from './duohong-auto-entry.js';
import {designStem} from './duohong-library.js';

export async function matchDraftRows(items, latest, {
  signal, request, progress, paint, readCatalogue, readMaterials, readDesigns
}) {
  for (const {row, order} of items) {
    const {line, values, edited} = row;
    row.models = entryModelCandidates(line);
    row.modelNotice = '';
    if (row.catalogueModel && row.catalogueModel === values.model && !Object.hasOwn(edited, 'model')) values.model = '';
    row.catalogueModel = undefined;
    if (values.model || Object.hasOwn(edited, 'model')) continue;
    if (row.models.length === 1) values.model = row.models[0];
    if (row.models.length < 2) continue;
    progress('正在查询多鸿型号目录 · 订单 ' + order.id + ' 子单 ' + (row.lineIndex + 1));
    try {
      const {skuId, productId} = line;
      const {model, factory} = await request('lookupModel', {connection: latest.connection, orderId: order.id, skuId, productId});
      signal.throwIfAborted();
      if (row.models.includes(model) && factory && (!values.factory || values.factory === factory)) {
        if (!Object.hasOwn(edited, 'factory')) values.factory ||= factory;
        values.model = row.catalogueModel = model;
      } else row.modelNotice = '当前工厂型号未核实，型号待核对。';
    } catch (err) {
      signal.throwIfAborted();
      if (['DUOHONG_CHANGED','DUOHONG_SCOPE','DUOHONG_TAB'].includes(err?.code)) throw err;
      row.modelNotice = err?.detail || '多鸿目录未确认可选的通用型号，请核对原生下拉。';
    }
  }
  signal.throwIfAborted();
  progress('已核对购买规格，正在准备材质和图库…');
  paint();
  const hasImage = items.some(({row}) => row.file || duohongOrderImage(row.line.image));
  let libraryProgress = '', materialProgress = '';
  const paintProgress = () => progress([materialProgress, libraryProgress].filter(Boolean).join(' · '));
  const libraryReady = hasImage ? readDesigns(signal, message => {
    libraryProgress = message;
    paintProgress();
  }).catch(() => ({images: [], warning:'图库读取失败'})).finally(() => { libraryProgress = ''; })
    : Promise.resolve({images: [], warning:''});
  const catalogue = await readCatalogue().catch(() => []);
  signal.throwIfAborted();
  const materials = hasImage && catalogue.length ? await readMaterials(catalogue, signal) : [];
  const photos = new Map();
  for (const [i, {row, order}] of items.entries()) {
    signal.throwIfAborted();
    materialProgress = '正在核对壳体 · 子单 ' + (i + 1) + ' / ' + items.length;
    paintProgress();
    const photo = await describeEntryPhoto(row.line, row.file, signal);
    signal.throwIfAborted();
    photos.set(row, photo);
    const matched = matchEntryMaterials(photo.source, materials);
    const recordedMaterials = recordedMaterialReferences(order.shop, row.line, latest.orders, catalogue);
    if (!Object.hasOwn(row.edited, 'material')) row.values.material = productionDraft(row.line).material
      || (matched.matchedMaterial ? materialDraftName(matched.matchedMaterial.name) : '');
    row.result = {...matched, recordedMaterials, designs: [], error:photo.error};
  }
  materialProgress = '';
  if (libraryProgress) paintProgress();
  paint();
  const {images:designs, warning} = await libraryReady;
  signal.throwIfAborted();
  for (const {row} of items) {
    const result = matchEntryDesigns(photos.get(row).source, designs);
    row.result = {...row.result, ...result};
    if (!Object.hasOwn(row.edited, 'design')) {
      row.values.design = productionDraft(row.line).design || (result.matchedDesign ? designStem(result.matchedDesign.name) : '');
    }
  }
  const failed = items.filter(({row}) => row.result.error).length;
  const message = failed === items.length ? '本单未取得可用于匹配的子单图片。'
    : (designs.length ? '匹配完成 · 已搜索 ' + designs.length + ' 张设计稿，请核对每行候选。'
      : '已生成材质候选 · 读取图库目录后可搜索设计稿。') + (failed ? ' 有 ' + failed + ' 条子单图片待处理。' : '');
  return {failed, warning, message: message + (warning ? ' 图库提示 ' + warning + '。' : '') + (!catalogue.length ? ' 广墨图册暂未读取。' : '')};
}
