import {skuPairs} from './duohong-sku-data.js';
import {recognizeDuohongModels} from './duohong-model-page.js';

export {skuPairs};

// V6's color dropdown and generated code can display a trailing [0]. Keep
// the raw ERP code for verification. Do not strip material/finish suffixes.
export const sheetColor = value => typeof value==='string' ? value.replace(/\[0\]$/u,'') : value;

const bySuffix = new Map(skuPairs.map(pair => [pair.matCode + '-' + pair.colorCode, pair]));
const byName = new Map(skuPairs.map(pair => [pair.material + '\0' + pair.color, pair]));
const materials = new Map(skuPairs.map(pair => [pair.matCode, pair.material]));
const colors = new Map(skuPairs.map(pair => [pair.colorCode, pair.color]));
const text = value => typeof value === 'string' ? value : '';
const productionFields = ['factory', 'model', 'material', 'color', 'design'];

// Only the original SKU ID determines the link generation. A known single code
// remains useful for correction, but can never prove a material/colour pair.
export function parseSkuId(skuId) {
  const id = text(skuId);
  const parsed = {kind: 'invalid', design: '', matCode: '', colorCode: '', material: '', color: '', issue: ''};
  if (/^\d+$/.test(id)) return {...parsed, kind: 'old'};
  const right = id.lastIndexOf('-');
  const left = id.lastIndexOf('-', right - 1);
  if (right <= 0 || left < 0) {
    return {...parsed, issue: id.trim() ? 'SKU ID 格式不完整' : '缺少原始 SKU ID'};
  }
  parsed.design = id.slice(0, left);
  parsed.matCode = id.slice(left + 1, right);
  parsed.colorCode = id.slice(right + 1);
  parsed.material = materials.get(parsed.matCode) ?? '';
  parsed.color = colors.get(parsed.colorCode) ?? '';
  if (!parsed.design.trim()) parsed.issue = 'SKU ID 缺少图片名称';
  else if (!parsed.material) parsed.issue = 'SKU ID 材质编码未匹配';
  else if (!parsed.color) parsed.issue = 'SKU ID 颜色编码未匹配';
  else if (!bySuffix.has(id.slice(left + 1))) parsed.issue = 'SKU ID 材质和颜色组合不符';
  else parsed.kind = 'new';
  return parsed;
}

// Normalization here is for checking restrictions only. Factory options are
// compared in full, never via this key or a shortened model name.
function restrictionKey(value) {
  return text(value).normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase().replace(/[\s#]/g, '').replace(/\.$/, '')
    .replace(/^(?:APPLE)?(?:IPHONE|苹果)/, 'IPHONE')
    .replace(/^(?:三星|SAMSUNG)(?:GALAXY)?|^GALAXY/, 'SAMSUNGGALAXY')
    .replace(/^传音(?=TECNO|INFINIX)|^(?:小米|XIAOMI)(?=POCO)|^OPPO(?=REALME)/, '')
    .replace(/^荣耀/, 'HONOR').replace(/^红米/, 'REDMI').replace(/^MOTOROLA/, 'MOTO');
}

function saleIssue(pair, model, pairModels) {
  if (!text(model).trim()) return pair?.restriction ? '请核对该材质和颜色的在售型号' : '';
  const key = restrictionKey(model);
  if (/^IPHONE(?:\d|10|X)(?!\d)/.test(key)) return 'iPhone 从 11 系列起售';
  // A factory-wide model option does not prove this exact combination is sold.
  const specific = pair && pairModels?.material === pair.material && pairModels?.color === pair.color;
  if (specific && !exactOption(pairModels.models, model)) return '该材质和颜色未确认在售型号';
  if (!pair?.restriction) return '';
  if (pair.fourOnly && !/^IPHONE(?:17|18)PRO(?:MAX)?$/.test(key)) return pair.restriction;
  for (const note of pair.restriction.split('\n')) {
    if (note === '仅苹果' && !/^(?:IPHONE|IPAD)/.test(key)) return note;
    if (note === '仅三星' && !key.startsWith('SAMSUNG')) return note;
    if (note.startsWith('仅列 ') && restrictionKey(note.slice(3)) !== key) return note;
    if (note.endsWith(' 仅黑色') && pair.color !== '黑色' && restrictionKey(note.slice(0, -4)) === key) return note;
    if (note.includes('详见该材质页') && !specific) return '请核对该材质和颜色的在售型号';
    const stopped = note.match(/^(.+) (?:已停售|停售|暂无)$/);
    if (!stopped) continue;
    // The sheet uses lists such as "iPhone 13、14、14 Plus、16 Plus".
    const apple = stopped[1].startsWith('iPhone ');
    for (const name of stopped[1].split('、')) {
      const full = apple && /^\d/.test(name) ? 'iPhone ' + name : name;
      if (restrictionKey(full) === key) return note;
    }
  }
  return '';
}

function exactOption(availableModels, model) {
  return Array.isArray(availableModels) && availableModels.filter(option => option === model).length === 1;
}

function pairFor(values) {
  return byName.get(text(values.material) + '\0' + text(values.color));
}

export function completionIssues(values = {}, {availableModels, pairModels} = {}) {
  const issues = [];
  const pair = pairFor(values);
  if (!text(values.material).trim()) issues.push('请补齐材质');
  if (!text(values.color).trim()) issues.push('请补齐颜色');
  if (!issues.length && !pair) issues.push('材质和颜色组合未收录');
  if (!text(values.design).trim()) issues.push('请补齐图片名称或明确选择无图');
  if (availableModels !== undefined && !exactOption(availableModels, values.model)) {
    issues.push('当前工厂未确认唯一在售型号');
  }
  const restriction = saleIssue(pair, values.model, pairModels);
  if (restriction) issues.push(restriction);
  return issues;
}

// These old-link references carry no production fields. Keep the complete
// source string for the V6 readback, including leading zeros and the suffix.
export function isLegacyReference(line) {
  return !line?.skuIssue && /^\d+$/.test(text(line?.skuId)) &&
    /^\d{19}(?:-\d{1,2})?$/.test(text(line?.code));
}

// V6 can split an old reference across the factory and model inputs. Only
// this exact, otherwise empty pair may be replaced from the live catalogues.
export function isSplitLegacyReference(line, before) {
  return isLegacyReference(line) && !!before && before.code === line.code &&
    /^\d{19}$/.test(before.factory) && /^\d{1,2}$/.test(before.model) &&
    typeof before.factory === 'string' && typeof before.model === 'string' &&
    before.code === before.factory + '-' + before.model &&
    before.material === '' && before.color === '' && before.image === '';
}

export function lookupFactory(line, result) {
  if (!result?.ok || !result.before) return '';
  if (isSplitLegacyReference(line, result.before)) {
    const matched = result.matchedFactory;
    return typeof matched === 'string' && /^\d{1,24}$/.test(matched) &&
      matched !== result.before.factory ? matched : '';
  }
  if (result.matchedFactory !== undefined) return '';
  if (isLegacyReference(line) && result.before.model && result.before.model !== result.model) return '';
  return result.before.factory;
}

function originalFields(line, issues, legacyReference) {
  const fields = {};
  if (line.code != null && line.code !== '' && !legacyReference) {
    const code = text(line.code).match(/^(\d{1,24})-([^-]*)-([^-]*)-([^-]*)-(.*)$/);
    if (!code) issues.push('原生产编码无法核对');
    else {
      const [, factory, material, model, color, image] = code;
      // An empty V6 record can end with a numeric reference or 无图. Neither
      // is proof of a chosen design. Keep the actual source code untouched.
      const name = image.trim();
      const design = name === '无图' || /^\d+$/.test(name) ? '' : name;
      Object.assign(fields, {factory, material, model, color:sheetColor(color), design});
    }
  }
  for (const field of productionFields) {
    const current = line.values?.[field];
    if (current == null || current === '') continue;
    if (typeof current !== 'string') {
      issues.push('原生产字段格式异常');
      continue;
    }
    if (fields[field] && fields[field] !== current) issues.push('原生产编码与当前字段不一致');
    fields[field] = current;
  }
  const saved = line.confirmed === 'full' ? productionFields : line.confirmed === 'basic' ? ['factory', 'model'] : [];
  if (saved.some(field => !fields[field]?.trim())) issues.push('已保存资料缺少原值，请重新核对');
  return fields;
}

export function matchSkuLine(line, {factory = '', edits = {}, availableModels, pairModels} = {}) {
  const parsed = parseSkuId(line.skuId);
  const {kind} = parsed;
  const issues = [];
  const legacyReference = isLegacyReference(line);
  const original = originalFields(line, issues, legacyReference);
  const edited = field => Object.hasOwn(edits ?? {}, field);
  const choose = (field, suggested) => edited(field) ? text(edits[field]) : original[field] || suggested;
  const candidates = recognizeDuohongModels(line.attributes, {requireCompleteAlternatives: true});
  const values = {
    factory: choose('factory', text(factory)),
    model: '',
    material: choose('material', parsed.material),
    color: choose('color', parsed.color),
    design: choose('design', parsed.design),
    quantity: Number.isSafeInteger(line.quantity) && line.quantity > 0 ? String(line.quantity) : ''
  };
  if (!values.quantity) issues.push('请核对本行购买数量');
  const needsFactory = !values.factory.trim() || (legacyReference && !original.factory && !text(factory).trim());
  if (needsFactory) issues.push('请确认工厂');
  else if (factory && values.factory !== factory) issues.push('工厂与当前选项不符');

  // In draft mode the first candidate is a suggestion. A supplied catalogue
  // must contain one exact enabled entry for the selected model.
  const pair = kind === 'old' ? null : pairFor(values);
  const eligible = availableModels === undefined ? candidates : candidates.filter(name => exactOption(availableModels, name));
  const preferred = eligible.find(name => !saleIssue(pair, name, pairModels));
  values.model = choose('model', preferred || eligible[0] || '');
  if (!candidates.length && !edited('model')) issues.push('购买规格中的型号不明确');
  else if (!values.model.trim()) issues.push(edited('model') ? '请补齐型号' : '未找到唯一在售型号');
  else if (candidates.length && !candidates.includes(values.model)) issues.push('型号与购买规格不符');
  if (kind === 'old') {
    if (values.model && availableModels !== undefined && !exactOption(availableModels, values.model)) {
      issues.push('当前工厂未确认唯一在售型号');
    }
    const restriction = saleIssue(null, values.model);
    if (restriction) issues.push(restriction);
  } else {
    const fields = {material: '材质', color: '颜色', design: '图片名称'};
    const missing = Object.keys(fields).filter(field => !parsed[field].trim());
    const corrected = missing.length ? missing.every(edited) : edited('material') || edited('color');
    if (parsed.issue && (!corrected || !text(line.skuId).trim())) issues.push(parsed.issue);
    for (const [field, label] of Object.entries(fields)) {
      if (!edited(field) && original[field] && parsed[field] && original[field] !== parsed[field]) {
        issues.push('已有' + label + '与 SKU ID 不符');
      }
    }
    issues.push(...completionIssues(values, {availableModels, pairModels}));
  }
  return {kind, values, issues: [...new Set(issues)], candidates, parsed, needsFactory};
}
