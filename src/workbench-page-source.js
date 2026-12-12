// Also loaded by the original workbench's Playwright adapter.
export async function readSupplierProduct(expectedId, options = {}) {
  const changed = () => ({error: '希音商品文档已变化。', requestNotSent: true, scopeChanged: true});
  if (!URL.canParse(options.expectedUrl)) return changed();
  const expected = new URL(options.expectedUrl);
  const productId = path => path.match(/-p-(\d{1,20})\.html$/)?.[1];
  const sameProduct = () => ["https://www.shein.com.mx", "https://shein.com.mx"].includes(location.origin)
    && location.origin === expected.origin && productId(expected.pathname) === expectedId && productId(location.pathname) === expectedId;
  if (!sameProduct()) return changed();
  const {origin} = location,sourceId=expectedId;
  const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible";
  const safeText = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const publicImage = value => {
    try {
      const url = new URL(value, origin);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch { /* Page does not provide a supported image. */ }
    return "";
  };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const publicCount = value => {
    const match = String(value ?? "").trim().match(/^(\d+|\d{1,3}(?:[,. ]\d{3})+)\s*(\+)?$/);
    if (!match) return null;
    const number = Number(match[1].replace(/[,. ]/g, ""));
    return Number.isSafeInteger(number) ? {number, capped: Boolean(match[2])} : null;
  };
  const query = (selector, root = document) => [...root.querySelectorAll(selector)].filter(visible);
  const reviewHeading = /^(?:opiniones de los clientes|comentarios de (?:los )?clientes|customer reviews|valoraciones)(?:\s*\([\d,. +]+\))?(?:\s*ver m[aá]s)?$/i;
  const reviewSections = '.product-comment,.product-intro__comment,.product-review,.product-detail__comment,[data-testid="product-reviews"],[id="product-review"]';
  const reviewRow = '[itemprop="review"],[data-review-id],[data-testid="review-item"],.product-comment__item,.product-review__item,.j-expose__product-review';
  const headingNode = () => query('h2,h3,[role="heading"],[class*="comment__title"],[class*="comment-title"]')
    .find(el => reviewHeading.test(safeText(el.innerText)));
  function reviewScope() {
    const heading = headingNode();
    const known = query(reviewSections).filter(el => heading && el.contains(heading) || el.querySelector(reviewRow));
    if (known.length) return known.at(-1);
    return heading?.closest("section") || heading?.parentElement?.parentElement;
  }
  function readReviewRows(root) {
    if (!root) return [];
    const rows = query(reviewRow, root);
    return rows.flatMap(row => {
      const star = row.querySelector('[itemprop="ratingValue"],[data-rating],[aria-label*="estrella" i],[title*="estrella" i],[aria-label*="out of" i]');
      const value = star?.getAttribute("content") || star?.getAttribute("data-rating") ||
        star?.getAttribute("aria-label") || star?.title || star?.innerText;
      const explicit = String(value || row.dataset?.rating || "").match(/^(?:rating:\s*)?([1-5])(?:[.,]0)?(?:\s|$|\/)/i);
      const selected = query('.sui-rate__icon--active,.sui-rate__icon.is-active,.rate-star.is-active,.product-comment__star--active', row).length;
      const stars = explicit ? Number(explicit[1]) : selected;
      const body = row.querySelector('[itemprop="reviewBody"],[data-testid="review-text"],.product-comment__item-content,.product-comment__content,.product-review__content,[class*="comment__item-content"]');
      const reviewText = safeText(body?.innerText || body?.getAttribute("content"));
      return stars >= 1 && stars <= 5 && reviewText ? [{stars, text: reviewText.slice(0, 240)}] : [];
    });
  }
  async function negativeReviews(product, count) {
    if (count?.number === 0) return {reviews: [], access: "none"};
    const rows = [];
    let sawRatedReview = false;
    const gather = input => {
      for (const row of input) {
        sawRatedReview = true;
        if (row.stars <= 3 && !rows.some(previous => previous.text === row.text) && rows.length < 20) rows.push(row);
      }
    };
    gather([product?.review].flat().flatMap(review => {
      const stars = Number(review?.reviewRating?.ratingValue);
      const text = safeText(review?.reviewBody).slice(0, 240);
      return Number.isInteger(stars) && stars >= 1 && stars <= 5 && text ? [{stars, text}] : [];
    }));
    let scope = reviewScope();
    if (scope) {
      scope.scrollIntoView({block: "center", behavior: "instant"});
      await pause(350);
      scope = reviewScope() || scope;
      gather(readReviewRows(scope));
      const more = query('button,[role="button"],a,[class*="view-more"]', scope).filter(el =>
        /^(?:ver (?:m[aá]s|todas? las opiniones)|view all (?:reviews)?|see all reviews)$/i.test(safeText(el.innerText)) &&
        (!el.matches("a[href]") || /^#/.test(el.getAttribute("href"))));
      if (more.length === 1 && rows.length < 20) {
        more[0].click();
        await pause(420);
      }
      const expanded = query('[role="dialog"],.sui-dialog,.sui-drawer').find(el =>
        query('h2,h3,[role="heading"],[class*="title"]', el).some(label => reviewHeading.test(safeText(label.innerText))));
      scope = expanded || reviewScope() || scope;
      gather(readReviewRows(scope));
      const trigger = query('button,[role="button"],[role="combobox"],.sui-select__input', scope)
        .filter(el => /^(?:estrellas|calificaci[oó]n|rating|stars)$/i.test(safeText(el.innerText || el.getAttribute("aria-label"))));
      const native = query("select", scope).find(el => [...el.options].some(option => /^1\s*(?:estrella|star)/i.test(option.text)));
      for (const stars of [1, 2, 3]) {
        if (rows.length >= 20) break;
        const target = new RegExp("^" + stars + "\\s*(?:estrellas?|stars?)(?:\\s*\\([\\d,. +]+\\))?$", "i");
        if (native) {
          const option = [...native.options].find(el => target.test(safeText(el.text)));
          if (!option) continue;
          native.value = option.value;
          native.dispatchEvent(new Event("change", {bubbles: true}));
        } else {
          let choices = query('button,[role="option"],[role="radio"],label', scope)
            .filter(el => target.test(safeText(el.innerText || el.getAttribute("aria-label"))));
          if (!choices.length && trigger.length === 1) {
            trigger[0].click();
            await pause(150);
            const panel = query('[role="listbox"],.sui-select__dropdown,.sui-select__popper');
            choices = panel.flatMap(el => query('[role="option"],li,button', el))
              .filter(el => target.test(safeText(el.innerText || el.getAttribute("aria-label"))));
          }
          if (choices.length !== 1 || choices[0].matches(':disabled,[aria-disabled="true"]')) continue;
          choices[0].click();
        }
        await pause(380);
        gather(readReviewRows(reviewScope() || scope));
        if (expanded) gather(readReviewRows(expanded));
      }
    }
    return {reviews: rows, access: sawRatedReview ? "sampled" : "unavailable"};
  }
  async function marketFields(product, structuredImages) {
    const rawOffers = [product?.offers].flat().filter(Boolean);
    const offers = rawOffers.length === 1 ? rawOffers[0] : null;
    const shop = query('a[href*="store-home"],a[href*="storeHome"],[data-testid="store-name"],.product-intro__store-name,.product-intro__shop-name,.product-intro__vendor-name')[0];
    const seller = offers?.seller || product?.seller;
    const sellerName = safeText(seller?.name) || safeText(shop?.innerText || shop?.title).replace(/^vendido por\s*:?\s*/i, "");
    const sellerLink = typeof seller?.url === "string" ? seller.url : (shop?.href || shop?.closest("a[href]")?.href || "");
    const sellerId = safeText(seller?.identifier?.value || seller?.identifier) ||
      sellerLink.match(/(?:storeCode|storeId|store_code)=([\w-]+)/i)?.[1] || "";
    const rawPrice = query('.product-intro__head-price .from,.product-intro__head-price [class*="sale"],.product-intro__head-price,[itemprop="price"]')[0];
    const priceText = safeText(rawPrice?.innerText);
    const displayPrice = priceText.match(/^(?:desde\s+)?(?:\$?\s*MXN\s*\$?|\$)\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)(?![\d.])/i)?.[1];
    const priceValue = offers?.priceCurrency === "MXN" ? (offers.price ?? offers.lowPrice) : displayPrice?.replaceAll(",", "");
    const price = /^\d+(?:\.\d+)?$/.test(String(priceValue || "")) ? Number(priceValue) : null;
    const priceFrom = Boolean(price !== null && (/desde|\d\s*[-–~]\s*\$?\d/i.test(priceText) ||
      (offers?.price == null && offers?.lowPrice != null && offers?.lowPrice !== offers?.highPrice)));
    const reported = publicCount(product?.aggregateRating?.reviewCount);
    const heading = safeText(headingNode()?.innerText);
    const count = reported || publicCount(heading.match(/\(([\d,. +]+)\)/)?.[1]);
    const gallery = query('.product-intro__thumbs img,.product-intro__thumbnail img,.product-intro__main-thumbs img,[data-testid="gallery-thumbnail"] img');
    const distinct = new Set(gallery.map(el => publicImage(el.currentSrc || el.src || el.getAttribute("data-src")))
      .filter(Boolean).map(url => new URL(url).pathname));
    const schemaImages = new Set(structuredImages.map(publicImage).filter(Boolean).map(url => new URL(url).pathname));
    const result = {seller: sellerName.slice(0, 150) || null, seller_id: sellerId.slice(0, 100) || null,
      price, price_from: price === null ? null : priceFrom,
      review_count: count?.number ?? null, review_count_lower_bound: count?.capped ?? null,
      gallery_count: distinct.size || (schemaImages.size > 1 ? schemaImages.size : null)};
    if (options.reviews) {
      const {reviews, access} = await negativeReviews(product, count);
      result.negative_reviews = reviews;
      result.review_access = access;
    }
    return result;
  }
  function hasCollectionAttributes(nodes, attributes) {
    const loading = '[aria-busy="true"],[role="progressbar"],[class*="skeleton" i]';
    if (nodes.some(node => node.closest('[aria-busy="true"]') || [...node.querySelectorAll(loading)].some(visible))) return false;
    const lines = attributes.flatMap(value => (value || "").split("\n")).map(safeText).filter(Boolean);
    if (lines.some(line => /(?:^|:\s*)(?:cargando|loading|chargement)\s*[.…]*$/i.test(line))) return false;
    return lines.some((line, index) => {
      const field = line.match(/^(?:material(?: exterior)?|composici[oó]n|(?:outer )?material|composition|tipo(?: de funda)?|case type):\s*(.*)$/i);
      if (!field) return false;
      const value = field[1] || lines[index + 1] || "";
      return Boolean(value && !value.includes(":") && !/^[-–—]+$/.test(value));
    });
  }
  // This function is injected on its own. Read the inline JSON from the
  // isolated world without running page code or retaining the rest of the data.
  function parseProductData(text, start) {
    let depth = 0, quoted = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (quoted && c === "\\") { i++; continue; }
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === "{") depth++;
      if (c === "}") depth--;
      if (depth !== 0) continue;
      // Live pages also start the next statement on a new line without a semicolon.
      if (!/^[ \t]*(?:;|[\r\n]|$)/.test(text.slice(i + 1))) return null;
      let data;
      try { data = JSON.parse(text.slice(start, i + 1)); } catch { return null; }
      const info = data?.modules?.productInfo;
      const id = info?.goods_id, canonical = data?.canonicalInfo?.goods_id;
      if ([id, canonical].some(value => value != null && String(value) !== sourceId)) return changed();
      const title = safeText(info?.goods_name), category = safeText(info?.cate_name);
      const details = info?.productDescriptionInfo, rows = details?.productDetails;
      if (id == null || !Array.isArray(rows)) return null;
      const fields = [];
      let complete = Boolean(title && category);
      function addField(row, grouped) {
        const name = safeText(row?.attr_name).replace(/:$/, ""), value = safeText(row?.attr_value);
        if (!name || !value || /^(?:[-–—]+|(?:cargando|loading|chargement)\s*[.…]*)$/i.test(value)) {
          complete = false;
          return;
        }
        if (!grouped) {
          if (fields.some(f => f.name === name && (f.value === value || f.value.split(/,\s*/).includes(value)))) return;
          complete = false;
        }
        fields.push({name, value});
      }
      for (const row of rows) addField(row, true);
      // SHEIN groups values in the displayed list, but can also supply one
      // row per value. Never lose a component or an accessory in that grouping.
      const full = details.completeProductDetails;
      if (Array.isArray(full)) for (const row of full) addField(row, false);
      const attributes = fields.map(({name, value}) => name + ": " + value);
      // The screening function reads at most 4,000 characters. Don't displace
      // the DOM fallback with a truncated block of untrusted attributes.
      if (attributes.join("\n").length > 4000) return null;
      const ready = complete &&
        fields.some(f => /^(?:material(?: exterior)?|composici[oó]n|composition|outer material)$/i.test(f.name)) &&
        fields.some(f => /^(?:tipo(?: de funda)?|case type)$/i.test(f.name));
      // Partial fields can veto a candidate but cannot authorize collection.
      return {title, category, attributes, ready};
    }
    return null;
  }
  const products = new WeakMap();
  function embeddedProduct() {
    let product = null;
    for (const script of document.scripts || []) {
      if (script.src) continue;
      const text = script.textContent || "";
      if (!text.includes("window.gbRawData")) continue;
      let cached = products.get(script);
      if (cached?.text !== text) {
        const markers = text.matchAll(/(?:^|[;\n])\s*window\.gbRawData\s*=\s*(?=\{)/g);
        cached = {text, entries: Array.from(markers, m => parseProductData(text, m.index + m[0].length))};
        products.set(script, cached);
      }
      for (const entry of cached.entries) {
        if (!entry) continue;
        if (entry.scopeChanged) return entry;
        if (product && JSON.stringify(product) !== JSON.stringify(entry)) return changed();
        product = entry;
      }
    }
    return product;
  }
  const deadline = Date.now() + 7500;
  let descriptionAttempts = 0, nextDescriptionAttempt = 0, detailSnapshot = "", detailStableSince = 0;
  do {
    if (!sameProduct()) return changed();
    if (/\/risk\/challenge|\/captcha/.test(location.pathname)
        || [...document.querySelectorAll("iframe[src*=captcha],input[type=password]")].some(visible)) {
      return {error: "希音要求登录或安全验证，请在网页处理后重试。",verification:true,requestNotSent:true};
    }
    const embedded = options.collectionDetails && !options.observation ? embeddedProduct() : null;
    if (embedded?.scopeChanged) return embedded;
    const metadata = [];
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const entries = JSON.parse(script.textContent);
        metadata.push(...[entries].flat().flatMap(entry => entry?.["@graph"] || [entry]).filter(Boolean));
      } catch { /* Missing or invalid structured data. */ }
    }
    const product = metadata.find(entry => [entry["@type"]].flat().includes("Product"));
    const crumbs = metadata.find(entry => [entry["@type"]].flat().includes("BreadcrumbList"));
    const heading = [...document.querySelectorAll(".product-intro__head-name,[data-testid=product-title],h1")].find(visible);
    const meta = name => document.querySelector('meta[property="' + name + '"]')?.content;
    const title = (embedded?.ready && embedded.title) || safeText(heading?.innerText) || safeText(product?.name) || safeText(meta("og:title")).split(/\s+\|\s+SHEIN/i)[0];
    const category = [
      embedded?.ready && embedded.category,
      ...(Array.isArray(crumbs?.itemListElement) ? crumbs.itemListElement.map(item => item.name || item.item?.name) : []),
      product?.category,
      ...[...document.querySelectorAll(".product-intro__breadcrumb,.breadcrumb,[aria-label*=breadcrumb i]")].filter(visible).map(el => el.innerText)
    ].map(safeText).filter(Boolean).join(" / ");
    const main = [...document.querySelectorAll("img.crop-image-container__img:not(.fsp-element),.product-intro__main img,[data-testid=product-image] img")]
      .find(el => visible(el) && publicImage(el.currentSrc || el.src));
    const images = [product?.image].flat().map(item => typeof item === "object" ? item?.url : item);
    const image = [main?.currentSrc || main?.src, ...images, meta("og:image")].map(publicImage).find(Boolean) || "";
    const attributeNodes = [...document.querySelectorAll(".product-intro__attr,.product-intro__attr-wrap,.product-intro__description,[data-testid=product-description]")];
    const attributes = options.collectionDetails
      ? attributeNodes.map(el=>visible(el)?el.innerText:[...el.children].map(child=>child.textContent).join("\n")||el.textContent)
      : attributeNodes.filter(visible).map(el=>el.innerText);
    const properties = (Array.isArray(product?.additionalProperty) ? product.additionalProperty : [])
      .map(item => [item.name, item.value].map(safeText).join(": "));
    const material = safeText(product?.material);
    const detailText = options.collectionDetails
      ? [...(embedded?.attributes || []), ...attributes, ...properties, material ? "Material: " + material : "", product?.description]
      : [product?.material, product?.description, ...properties, ...attributes];
    const features = detailText
      .flatMap(value => typeof value === "string" ? value.split("\n") : [])
      .map(safeText).filter(Boolean).join("\n").slice(0, 4500);
    const imageLabel = safeText(main?.alt).slice(0, 400);
    if (title && (image || options.requireImage === false) && (!options.requireCategory || category)) {
      if (options.collectionDetails && !options.observation) {
        const attributesReady = embedded?.ready || hasCollectionAttributes(attributeNodes, attributes);
        // SHEIN may render the description before its click handler is ready.
        // Only retry this read-only control when it still reports itself collapsed.
        if (!attributesReady && descriptionAttempts < 3 && Date.now() >= nextDescriptionAttempt) {
          const controls=[...document.querySelectorAll('button,[role="button"]')]
            .filter(el=>visible(el)&&!el.disabled&&el.getAttribute('aria-disabled')!=='true'&&
              el.getAttribute('aria-expanded')!=='true'&&
              safeText((el.innerText||'').split('\n')[0]).toLowerCase()==='descripción');
          if (controls.length === 1 && (!descriptionAttempts || controls[0].getAttribute('aria-expanded') === 'false')) {
            descriptionAttempts++;
            nextDescriptionAttempt = Date.now() + (descriptionAttempts === 1 ? 2000 : 2800);
            controls[0].click();
          }
        }
        const snapshot = attributesReady ? [title, category, features].join("\n") : "";
        if (snapshot !== detailSnapshot) {
          detailSnapshot = snapshot;
          detailStableSince = Date.now();
        }
        if (!snapshot || Date.now() - detailStableSince < 360) {
          const remaining = deadline - Date.now();
          if (remaining <= 0) break;
          await pause(Math.min(180, remaining));
          continue;
        }
      }
      const result = {sourceId, title: title.slice(0, 400), category: category.slice(0, 750), image, imageLabel, features};
      if (options.editDetails) {
        const variants = [product?.hasVariant].flat().filter(Boolean);
        const visibleOptions = query(
          '.product-intro__size [role="radio"],.product-intro__size button,.product-intro__size-radio,.product-intro__size-select [role="option"],[data-testid="size-option"]'
        );
        result.description = safeText(product?.description).slice(0, 12000);
        result.specifications = [...new Set([
          ...visibleOptions.filter(element => !element.matches(':disabled,[aria-disabled="true"],[class*="soldout" i]'))
            .map(element => safeText(element.innerText || element.getAttribute("aria-label") || element.title)),
          ...variants.flatMap(variant => [variant.name, variant.size]).map(safeText),
          ...properties
        ].filter(Boolean))].slice(0, 120);
      }
      if (options.collectionDetails) result.collectionDetailsReady = !options.observation;
      if (options.market) result.market = await marketFields(product, images);
      return result;
    }
    if (options.observation) break;
    await new Promise(resolve => setTimeout(resolve, 180));
  } while (Date.now() < deadline);
  return {sourceId, title: "", category: "", image: "", features: "", ...(options.collectionDetails ? {collectionDetailsReady: false} : {})};
}
