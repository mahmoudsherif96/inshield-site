/* InShield catalogue — admin worker.
   Serves the static site from ./dist and adds, on top of it:
     - a signed-cookie admin session (no password ever lives in this file)
     - the admin panel at /admin
     - an overlay of panel-published models on catalogue.json, pages-manifest.json
       and the uploaded kit drawings under /assets/img/drawings/admin-*
   Secrets used: ADMIN_USER, ADMIN_PASS_HASH, SESSION_SECRET.
   Storage: KV namespace bound as CATALOGUE_KV (keys: live:v1, draft:v1, img:<file>).
*/
import { loginPage, panelPage, LOGIN_JS, PANEL_JS, ORDERS_JS, SEO_JS, OPS_JS, STATS_JS, STOCK_JS, BOOKADMIN_JS, WARRANTY_JS, GARAGE_JS, INLINE_JS, PARTS_JS } from './ui.js';
/* المرحلة هـ (الكتالوج) والمرحلة و (الحجوزات): شاشات البانل ومساراتها
   في ملفين مستقلين، عشان مسار الـCMS ما يعدّلش نفس السطور. */
import { CAT_JS, BOOK2_JS } from './ext2panel.js';
import { ext2Api, bookOptions, publicCoupon, wrapSectionBody, notifDropRef } from './ext2.js';
import { certViewHtml, CERT_VIEW_CSS } from './certview.js';
import { buildPdfFromJpeg } from './certpdf.js';
import { certPdfData } from './certdata.js';
import { warrantyWindow, cairoToday } from './certdates.js';
import { ordersList, ordersSave, ordersDelete, ordersCsv, publicOrder, ORDER_STATUSES, ORDER_SERVICES } from './orders.js';
import { bookFieldsList, bookFieldsSave } from './bookfields.js';
import { bookBody, BOOK_JS } from './book.js';
import { seoRead, seoSave, seoHead, seoRedirect, trackHosts, trackJs, emptySeo, normPath, cleanSeo } from './seo.js';
/* الريبو اللي اللوحة بتحفظ فيه. كان فيه متغيّر بيئة على السيرفر بيشاور
   على ريبو مش موجود (inshield-catalogue)، فكل حفظ من اللوحة كان بيفشل
   والتعديل يفضل شغّال على الموقع ومش محفوظ. الريبو بقى ثابت في الكود. */
const GH_REPO = 'mahmoudsherif96/inshield-site';
import { rollsList, rollsSave, rollsUse, rollsDelete, rollsCsv } from './rolls.js';
import { auditList, auditAdd, auditCsv, maintenanceGet, maintenanceSet, maintenancePage, backupBundle } from './audit.js';
import { piecesPhrase, homeBlocks, fillHome } from './ssr.js';
import { validateSlides, replaceSlider, KINDS as SLIDE_KINDS, MAX_SLIDES } from './slides.js';
import { validateFaq, replaceFaq, MAX_FAQ } from './faq.js';
import { shippedBrands, validateBrands, applyBrands, applyBrandMarks, validateMarks, isUploadedMark, MAX_BRAND_NAME } from './brands.js';
import { FONT_FAMILIES, FONT_WEIGHTS, FONT_LINES, FONT_SCALE_MIN, FONT_SCALE_MAX, FONT_DEFAULT, normalizeFonts, fontsFromDoc, fontsCss } from './fonts.js';
import { GUIDES, GUIDE_PATHS } from './guides.js';
import { commitFiles, ghHeaders } from './commit.js';
import { BA_SERVICES, baClean, injectBeforeAfter, pianoCompareHtml } from './beforeafter.js';
import { screensClean, screensList, screensCounts, applyOverlay, drawingFor, modelIdFromName, SCREENS_PARTS } from './screens.js';
import { withTexts, textsApi, readTextPreview } from './texts.js';
import { pagesApi, rootInner as pgRootInner, PAGE_DEFS, pageMetaOverrides, readImageOverrides, guideMapFor } from './pages.js';
import { siteApi, withSiteData, readSiteLive } from './sitedata.js';
import { previewEnv, mintPreview } from './preview.js';
import { validateItems, MAX_ITEMS } from './gallery.js';
import { pathFor, brandPath, buildIndex, resolve as resolvePath, SECTIONS, SLUG_FIX, screenSlug, screenRawId } from './routes.js';
import { buildSsr } from './ssr.js';
import { SEO_PAGES } from './seo-pages.js';
import { findModel, rowsForPicker, piecesOf, validatePieces, writePieces, photoEntry, readLedger, upsertLedger, removeFromLedger, PHOTO_LEDGER } from './cars.js';
import { validateAggregate, validateCards, buildFiles } from './reviews.js';
import { DRAWINGS_ON } from './drawings.js';
export { ViewCounter } from './views.js';

const COOKIE = 'inshield_admin';
/* الجلسة أسبوع. كانت ٣٠ يوم، وده أطول من اللازم للوحة فيها كل حاجة. */
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const FAIL_LIMIT = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const MAX_UPLOAD = 6 * 1024 * 1024;

const enc = new TextEncoder();
const fails = new Map();
let globalFails = { n: 0, at: 0, lockedUntil: 0 };

/* لو التخزين مقفول والطلب رجع فشل، الرسالة لازم تقول الحقيقة: الخدمة مش قادرة
   تقرا، مش «مفيش حاجة». الرسالة الغلط دي هي اللي خلت صاحب الموقع يحس إن البانل
   بايظ وهو شغال. */
function jsonResp(obj, status = 200, headers = {}) {
  try {
    if (STORAGE_DOWN && obj && typeof obj === 'object' && !Array.isArray(obj)) {
      if (obj.ok === false && !obj.storageMsg) {
        obj = Object.assign({}, obj, { error: STORAGE_MSG, storageDown: true, storageMsg: true });
      } else if (obj.ok !== false) {
        obj = Object.assign({}, obj, { storageDown: true });
      }
    }
  } catch (e) {}
  try { if (obj && typeof obj === 'object' && !Array.isArray(obj)) obj.kvGets = KVGETS; } catch (e) {}
  try { if (KV_ERR && obj && typeof obj === 'object' && !Array.isArray(obj)) obj.kvErr = KV_ERR; } catch (e) {}
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, headers)
  });
}

function b64u(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(str) {
  const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
function eqBytes(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

async function pbkdf2(pw, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return new Uint8Array(bits);
}

/* ADMIN_PASS_HASH = pbkdf2$sha256$<iterations>$<salt b64url>$<hash b64url> */
function normPass(p) {
  try { return String(p == null ? '' : p).normalize('NFKC').trim(); }
  catch (e) { return String(p == null ? '' : p).trim(); }
}

/* The panel can change its own password, so the hash lives in KV; the Worker
   secret is the seed that a fresh deploy or a wiped KV falls back to. */
async function effectiveHash(env) {
  try {
    if (env.CATALOGUE_KV) {
      const stored = await env.CATALOGUE_KV.get('admin:pass');
      if (stored && stored.indexOf('pbkdf2$') === 0) return stored;
    }
  } catch (e) {}
  return env.ADMIN_PASS_HASH || '';
}

async function effectiveUser(env) {
  try {
    if (env.CATALOGUE_KV) {
      const u = await env.CATALOGUE_KV.get('admin:user');
      if (u && u.trim()) return u.trim();
    }
  } catch (e) {}
  return String(env.ADMIN_USER || '');
}

async function sessionEpoch(env) {
  try {
    if (env.CATALOGUE_KV) {
      const v = await env.CATALOGUE_KV.get('admin:epoch');
      const n = parseInt(v, 10);
      if (Number.isFinite(n)) return n;
    }
  } catch (e) {}
  return 0;
}

/* ================= الصلاحيات والمستخدمين =================
   كل قسم في اللوحة له صلاحية، وكل مسار على السيرفر بيعلن الصلاحية اللي بيحتاجها
   في ROUTE_PERMS تحت. مسار مش معلن = مسار مش بيتنفذ.
   الصلاحيات بتتقرا من التخزين مع كل طلب، مش من الكوكي: الكوكي بيقول «مين»،
   والتخزين بيقول «ليه إيه». عشان كده سحب صلاحية من حد بيمشي من أول طلب بعده. */
export const PERMS = [
  { id: 'sections.edit', ar: 'الأقسام', desc: 'يضيف قسم جديد ويعدّل عنوانه ونصه وصوره وترتيبه، ويخفي قسم أو يظهره. التعديل بيتحفظ في مسودة لحد ما صاحب الحساب ينشرها.' },
  { id: 'sections.publish', ar: 'نشر الأقسام', desc: 'ينشر تعديلات الأقسام على الموقع.', ownerOnly: true },
  { id: 'banners.edit', ar: 'البانرات', desc: 'يضيف بانر، ويغيّر صورته ولينكه ومكانه ونطاقه، ويشغّله أو يوقفه.' },
  { id: 'banners.publish', ar: 'نشر البانرات', desc: 'ينشر البانرات على الموقع، والمفتاح الواحد اللي بيطفي كل البانرات مرة واحدة.', ownerOnly: true },
  { id: 'beforeafter.edit', ar: 'قبل/بعد', desc: 'يرفع صور قبل وبعد لنفس العربية، ويربطها بصفحة العربية أو بصفحة الفيلم، ويكتب الكابشن بالعربي والإنجليزي.' },
  { id: 'beforeafter.publish', ar: 'نشر قبل/بعد', desc: 'ينشر صور قبل/بعد على الموقع، ويشيل أي واحدة منها.', ownerOnly: true },
  { id: 'screens.edit', ar: 'قسم الشاشات والعدادات', desc: 'يرفع رسمة لموديل، ويخفي موديل من القسم، ويستورد صور كتير مرة واحدة.' },
  { id: 'screens.publish', ar: 'نشر قسم الشاشات', desc: 'ينشر تعديلات قسم الشاشات على الموقع.', ownerOnly: true },
  { id: 'cars.add', ar: 'إضافة عربية أو ماركة', desc: 'يضيف عربية جديدة أو ماركة جديدة، وتفضل مسودة لحد ما حد ينشرها.' },
  { id: 'cars.edit', ar: 'تعديل بيانات عربية أو ماركة', desc: 'يغيّر اسم عربية موجودة أو ماركة موجودة، وعنوانها وسنينها وفئاتها.' },
  { id: 'cars.remove', ar: 'شيل عربية أو ماركة', desc: 'يشيل عربية أو ماركة من الموقع. الشيل بيفضل في المسودة الأول، والرجوع عنه دوسة واحدة.' },
  { id: 'cars.media', ar: 'صور ورسومات العربيات', desc: 'يغيّر رسمة الكيت وصورة الداخلية، ويحطها أو يشيلها.' },
  { id: 'cars.pieces', ar: 'قطع الكيت', desc: 'يعدّل قايمة القطع اللي بتظهر على صفحة العربية.' },
  { id: 'cars.publish', ar: 'نشر العربيات على الموقع', desc: 'ينشر اللي في المسودة على الموقع، ويشيل عربية منه.', ownerOnly: true },
  { id: 'theme.edit', ar: 'ألوان الموقع', desc: 'يغيّر ألوان الموقع ويحفظها في مسودة، من غير ما حد يشوفها.' },
  { id: 'theme.publish', ar: 'نشر الألوان', desc: 'ينشر الألوان على الموقع.', ownerOnly: true },
  { id: 'fonts.edit', ar: 'خطوط الموقع', desc: 'يغيّر خط الموقع وحجم النص ووزن العناوين، ويحفظها في مسودة.' },
  { id: 'fonts.publish', ar: 'نشر الخطوط', desc: 'ينشر الخطوط على الموقع.', ownerOnly: true },
  { id: 'site.edit', ar: 'بيانات الموقع', desc: 'يعدّل رقم الواتساب والتليفون، ولينكات السوشيال واللوكيشن، واللوجو، ويحفظهم في مسودة.' },
  { id: 'site.publish', ar: 'نشر بيانات الموقع', desc: 'ينشر أرقام وروابط الموقع على الموقع.', ownerOnly: true },
  { id: 'faq.edit', ar: 'الأسئلة الشائعة', desc: 'يضيف سؤال ويعدّل جوابه ويرتّبهم ويشيلهم، ويحفظهم في مسودة.' },
  { id: 'faq.publish', ar: 'نشر الأسئلة الشائعة', desc: 'ينشر الأسئلة على الموقع.', ownerOnly: true },
  { id: 'brands.edit', ar: 'الماركات', desc: 'يعدّل اسم الماركة بالعربي واللاتيني، ويرتّبهم، ويغيّر العلامة، ويحفظ في مسودة.' },
  { id: 'brands.publish', ar: 'نشر الماركات', desc: 'ينشر تعديلات الماركات على الموقع.', ownerOnly: true },
  { id: 'slider.edit', ar: 'السلايدر', desc: 'يضيف شريحة ويعدّل صورتها ونصها ويرتّبها ويشيلها.' },
  { id: 'slider.publish', ar: 'نشر السلايدر', desc: 'ينشر السلايدر على الموقع.', ownerOnly: true },
  { id: 'gallery.edit', ar: 'سابقة الأعمال', desc: 'يضيف شغل جديد بصورته ولينكه، ويرتّبه، ويشيله.' },
  { id: 'gallery.publish', ar: 'نشر سابقة الأعمال', desc: 'ينشر سابقة الأعمال على الموقع.', ownerOnly: true },
  { id: 'reviews.edit', ar: 'التقييمات', desc: 'يعدّل كروت آراء العملاء، ورقم التقييم وعدده اللي من جوجل.' },
  { id: 'reviews.publish', ar: 'نشر التقييمات', desc: 'ينشر التقييمات على الموقع.', ownerOnly: true },
  { id: 'featured.edit', ar: 'الأكثر مبيعاً وقسم الكهربا', desc: 'يغيّر شريط الأكثر مبيعاً وترتيبه، وقايمة قسم الكهربا.' },
  { id: 'featured.publish', ar: 'نشر الأكثر مبيعاً', desc: 'ينشر الشريط وقسم الكهربا على الموقع.', ownerOnly: true },
  { id: 'views.read', ar: 'عدّاد فتح العربيات', desc: 'يشوف عدّاد فتح صفحات العربيات. قراءة بس.' },
  { id: 'home.edit', ar: 'أقسام الصفحة الرئيسية', desc: 'يعدّل نص قسم من أقسام الرئيسية ويحفظه مسودة.' },
  { id: 'home.publish', ar: 'نشر أقسام الرئيسية', desc: 'ينشر تعديل الأقسام على الموقع.', ownerOnly: true },
  { id: 'texts.edit', ar: 'نصوص الموقع', desc: 'يعدّل أي كلام ظاهر على الموقع من مكان واحد: عناوين، أزرار، فوتر، صفحات، أسئلة، ورسايل الواتساب. التعديل بيبان على الموقع فورًا.' },
  { id: 'texts.publish', ar: 'تثبيت نصوص الموقع', desc: 'يسجّل تعديلات النصوص في الريبو عشان تفضل بعد أي ديبلوي.', ownerOnly: true },
  { id: 'stock.read', ar: 'مخزون الرولات', desc: 'يشوف الرولات والباقي منها، ويسجّل استهلاك.' },
  { id: 'stock.manage', ar: 'إضافة رول أو حذفه', desc: 'يضيف رول جديد بالمتر أو يشيل رول.' },
  { id: 'seo.edit', ar: 'السيو وأكواد التتبع', desc: 'يعدّل عنوان ووصف أي صفحة، ويحوّل رابط قديم لرابط جديد، ويحط أكواد جوجل وفيسبوك وملف robots. التعديل بيتحفظ في مسودة.' },
  { id: 'seo.publish', ar: 'نشر السيو', desc: 'ينشر عناوين وأوصاف الصفحات وأكواد التتبع على الموقع.', ownerOnly: true },
  { id: 'orders.read', ar: 'الطلبات والحجوزات', desc: 'يشوف الطلبات اللي جاية من الموقع، والحالة بتاعة كل طلب، وينزّل الشيت. قراءة وتعديل الحالة.' },
  { id: 'orders.manage', ar: 'إضافة طلب أو حذفه', desc: 'يضيف طلب بالإيد (طلب جاي على التليفون أو واتساب) أو يشيل طلب.' },
  { id: 'team.manage', ar: 'المستخدمين والصلاحيات', desc: 'يضيف حد ويحدد هو يشوف إيه، ويغيّر صلاحياته، ويشيله.' }
];
export const PERM_IDS = PERMS.map(function (p) { return p.id; });
const OWNER = '*';
/* النشر مقفول على صاحب الحساب. مش بيتوهب من اللوحة لأي حد، والسيرفر بيرفضه
   حتى لو الطلب جه من مكان تاني. لو اتقرر يوم إن حد ياخد نشر، ده سطر واحد هنا. */
export const OWNER_ONLY = PERMS.filter(function (p) { return p.ownerOnly; }).map(function (p) { return p.id; });

/* المسارات وصلاحياتها. null = مفتوح (الدخول بس)، [] = أي حد داخل،
   ['a','b'] = واحد منهم على الأقل. */
export const ROUTE_PERMS = {
  'POST login': null,
  /* الخروج مفتوح: بيمسح الكوكي وبس، ومحتاجه يشتغل حتى لو الجلسة بقت باطلة */
  'POST logout': null,
  'GET state': [],
  'POST password': [],
  'POST username': ['team.manage'],
  'GET models': ['cars.add', 'cars.edit', 'cars.media', 'cars.pieces'],
  'GET model-info': ['cars.edit', 'cars.add'],
  'POST models/edit': ['cars.edit'],
  'POST brands/delete': ['cars.remove'],
  'POST brands/add': ['cars.add'],
  'POST models/delete': ['cars.remove'],
  'POST models': ['cars.add'],
  'POST upload': ['cars.add', 'cars.media', 'cars.pieces', 'slider.edit', 'gallery.edit', 'brands.edit', 'theme.edit', 'beforeafter.edit', 'screens.edit'],
  'GET logo': ['theme.edit', 'theme.publish'],
  'POST logo': ['theme.edit'],
  'POST logo/reset': ['theme.edit'],
  'POST delete': ['cars.add', 'cars.remove'],
  'POST publish': ['cars.publish'],
  'POST unpublish': ['cars.publish'],
  'GET theme': ['theme.edit', 'theme.publish'],
  'POST theme': ['theme.edit'],
  'POST theme/reset': ['theme.edit'],
  'POST theme/discard': ['theme.edit'],
  'POST theme/publish': ['theme.publish'],
  'GET fonts': ['fonts.edit', 'fonts.publish'],
  'POST fonts': ['fonts.edit'],
  'POST fonts/reset': ['fonts.edit'],
  'POST fonts/discard': ['fonts.edit'],
  'POST fonts/publish': ['fonts.publish'],
  'GET shape': ['theme.edit', 'theme.publish'],
  'GET shipping': ['cars.edit', 'cars.publish'],
  'POST shipping/save': ['cars.edit'],
  'POST shipping/discard': ['cars.edit'],
  'POST shipping/publish': ['cars.publish'],
  'GET install': ['cars.edit', 'cars.publish'],
  'POST install/save': ['cars.edit'],
  'POST install/discard': ['cars.edit'],
  'POST install/publish': ['cars.publish'],
  'GET chrome': ['sections.edit', 'sections.publish'],
  'POST chrome/save': ['sections.edit'],
  'POST chrome/discard': ['sections.edit'],
  'POST chrome/publish': ['sections.publish'],
  'GET notlisted': ['cars.edit', 'cars.publish'],
  'POST notlisted/save': ['cars.edit'],
  'POST notlisted/discard': ['cars.edit'],
  'POST notlisted/publish': ['cars.publish'],
  'GET popup': ['sections.edit', 'sections.publish'],
  'POST popup/save': ['sections.edit'],
  'POST popup/discard': ['sections.edit'],
  'POST popup/publish': ['sections.publish'],
  'GET occasions': ['theme.edit', 'theme.publish'],
  'POST occasions/save': ['theme.edit'],
  'POST occasions/discard': ['theme.edit'],
  'POST occasions/publish': ['theme.publish'],
  'POST shape/save': ['theme.edit'],
  'POST shape/discard': ['theme.edit'],
  'POST shape/publish': ['theme.publish'],
  'GET views': ['views.read'],
  'POST taps/clear': ['views.read'],
  'GET day-rows': ['views.read'],
  'GET quota': ['views.read'],
  'GET analytics': ['views.read'],
  'GET slides': ['slider.edit', 'slider.publish'],
  'POST slides/draft': ['slider.edit'],
  'POST slides/reset': ['slider.edit'],
  'POST slides/discard': ['slider.edit'],
  'POST slides/publish': ['slider.publish'],
  'GET faq': ['faq.edit', 'faq.publish'],
  'POST faq/draft': ['faq.edit'],
  'POST faq/reset': ['faq.edit'],
  'POST faq/discard': ['faq.edit'],
  'POST faq/publish': ['faq.publish'],
  'GET texts': ['texts.edit', 'texts.publish'],
  'POST texts/scan': ['texts.edit'],
  'POST texts/save': ['texts.edit'],
  'POST texts/reset': ['texts.edit'],
  'POST texts/publish': ['texts.publish'],
  'POST texts/preview': ['texts.edit'],
  'POST texts/discard': ['texts.edit'],
  /* معاينة قبل النشر: توكن مؤقت بيعرض المسودة لصاحب الموقع بس */
  'POST preview/mint': ['slides.edit', 'faq.edit', 'gallery.edit', 'brands.edit', 'reviews.edit', 'featured.edit', 'theme.edit', 'fonts.edit', 'sections.edit', 'banners.edit', 'seo.edit', 'beforeafter.edit', 'screens.edit'],
  /* شاشة أجزاء الموقع: حالة كل جزء (فيه مسودة ولا لأ) */
  'GET parts': [],
  /* بيانات الموقع: الأرقام والروابط واللوجو */
  'GET site-data': ['site.edit', 'site.publish'],
  'POST site-data/save': ['site.edit'],
  'POST site-data/reset': ['site.edit'],
  'POST site-data/discard': ['site.edit'],
  'POST site-data/preview': ['site.edit'],
  'POST site-data/publish': ['site.publish'],
  'GET pages/text': ['texts.edit', 'texts.publish'],
  'POST pages/text/save': ['texts.edit'],
  'POST pages/text/reset': ['texts.edit'],
  'POST pages/text/preview': ['texts.edit'],
  'POST pages/text/publish': ['texts.publish'],
  'POST pages/text/discard': ['texts.edit'],
  'GET brands': ['brands.edit', 'brands.publish'],
  'POST brands/draft': ['brands.edit'],
  'POST brands/reset': ['brands.edit'],
  'POST brands/discard': ['brands.edit'],
  'POST brands/publish': ['brands.publish'],
  'POST backup/run': ['brands.publish'],
  /* سجل الضمان: بيانات عملا - بتتخزن في التخزين بس، ومش بتتكتب في الريبو
     العام ولا في نسخة الاحتياط اللي على فرع عام. */
  'GET audit': ['team.manage'],
  'GET audit/export': ['team.manage'],
  'GET backup': ['team.manage'],
  'GET maintenance': ['team.manage'],
  'POST maintenance': ['team.manage'],
  'GET seo': ['seo.edit'],
  'POST seo/save': ['seo.edit'],
  'POST seo/publish': ['seo.publish'],
  'POST seo/discard': ['seo.edit'],
  'GET rolls': ['stock.read'],
  'GET rolls/export': ['stock.read'],
  'POST rolls/save': ['stock.manage'],
  'POST rolls/use': ['stock.read'],
  'POST rolls/delete': ['stock.manage'],
  'GET stats': ['views.read'],
  'GET bookfields': ['orders.read'],
  'POST bookfields/save': ['orders.read'],
  'GET orders': ['orders.read'],
  'POST orders/save': ['orders.read'],
  'POST orders/delete': ['orders.manage'],
  'GET orders/export': ['orders.read'],
  'GET warranty': ['cars.edit'],
  'POST warranty/save': ['cars.edit'],
  'POST warranty/delete': ['cars.edit'],
  'GET warranty/export': ['cars.edit'],
  'GET warranty/pdf': ['cars.edit'],
  'GET warranty/cert': ['cars.edit'],
  'GET cert-data': ['cars.edit'],
  'POST cert-image': ['cars.edit'],
  'GET numbers': ['views.read'],
  'GET prices': ['cars.edit'],
  'POST prices/off': ['cars.edit'],
  'POST prices/publish': ['cars.publish'],
  'POST prices/discard': ['cars.edit'],
  'POST prices/save': ['cars.edit'],
  'GET index': [],
  'GET sections': ['sections.edit'],
  'POST sections/save': ['sections.edit'],
  'POST sections/delete': ['sections.edit'],
  'POST sections/order': ['sections.edit'],
  'POST sections/publish': ['sections.publish'],
  'POST sections/discard': ['sections.edit'],
  'GET banners': ['banners.edit', 'banners.publish'],
  'POST banners/save': ['banners.edit'],
  'POST banners/delete': ['banners.edit'],
  'POST banners/off': ['banners.publish'],
  'POST banners/publish': ['banners.publish'],
  'POST banners/discard': ['banners.edit'],
  'GET beforeafter': ['beforeafter.edit', 'beforeafter.publish'],
  'POST beforeafter/save': ['beforeafter.edit'],
  'POST beforeafter/delete': ['beforeafter.edit'],
  'POST beforeafter/publish': ['beforeafter.publish'],
  'POST beforeafter/discard': ['beforeafter.edit'],
  'GET screens': ['screens.edit', 'screens.publish'],
  'POST screens/draw': ['screens.edit'],
  'POST screens/draw/remove': ['screens.edit'],
  'POST screens/hide': ['screens.edit'],
  'POST screens/import': ['screens.edit'],
  'POST screens/publish': ['screens.publish'],
  'POST screens/discard': ['screens.edit'],
  'GET sheet': ['cars.pieces', 'cars.edit'],
  'POST sheet': ['cars.pieces', 'cars.edit'],
  'GET gallery': ['gallery.edit', 'gallery.publish'],
  'POST gallery/draft': ['gallery.edit'],
  'POST gallery/reset': ['gallery.edit'],
  'POST gallery/discard': ['gallery.edit'],
  'POST gallery/publish': ['gallery.publish'],
  'GET catalogue': ['cars.edit'],
  'POST catalogue/hide': ['cars.edit'],
  'GET cars/rows': ['cars.edit', 'cars.pieces', 'cars.media'],
  'GET cars/pieces': ['cars.pieces', 'cars.edit'],
  'POST cars/pieces/draft': ['cars.pieces'],
  'POST cars/pieces/publish': ['cars.publish'],
  'GET cars/photo': ['cars.media', 'cars.edit'],
  'POST cars/photo/draft': ['cars.media'],
  'POST cars/photo/publish': ['cars.publish'],
  'GET home': [],
  'POST home/publish': ['home.publish'],
  'GET home/health': [],
  'GET reviews': ['reviews.edit'],
  'POST reviews/draft': ['reviews.edit'],
  'POST reviews/reset': ['reviews.edit'],
  'POST reviews/discard': ['reviews.edit'],
  'POST reviews/publish': ['reviews.publish'],
  'GET featured': ['featured.edit'],
  'POST featured/draft': ['featured.edit'],
  'POST featured/reset': ['featured.edit'],
  'POST featured/discard': ['featured.edit'],
  'POST featured/publish': ['featured.publish'],
  'GET users': ['team.manage'],
  'POST users/add': ['team.manage'],
  'POST users/update': ['team.manage'],
  'POST users/owner': ['team.manage'],
  'POST users/unlock': ['team.manage'],
  'POST users/password': ['team.manage'],
  'POST users/remove': ['team.manage'],
  /* المرحلة هـ و و (ext2.js): الكتالوج والحجوزات. */
  'GET ext2/overview': ['cars.edit', 'cars.publish', 'orders.read', 'orders.manage'],
  'GET ext2/sections': ['sections.edit', 'sections.publish'],
  'POST ext2/sections/parent': ['sections.edit'],
  'GET ext2/cardb': ['cars.edit', 'cars.pieces', 'cars.publish'],
  'POST ext2/cardb/price': ['cars.edit'],
  'POST ext2/cardb/lock': ['cars.publish'],
  'POST ext2/import/preview': ['cars.edit', 'cars.pieces'],
  'POST ext2/import/apply': ['cars.publish'],
  'GET ext2/pkgs': ['cars.edit', 'cars.publish'],
  'POST ext2/pkgs/save': ['cars.edit'],
  'POST ext2/pkgs/delete': ['cars.edit'],
  'GET ext2/coupons': ['cars.edit', 'cars.publish'],
  'POST ext2/coupons/save': ['cars.edit'],
  'POST ext2/coupons/delete': ['cars.edit'],
  'GET ext2/sched': ['orders.read', 'orders.manage'],
  'POST ext2/sched/save': ['orders.manage'],
  'GET ext2/avail': ['orders.read', 'orders.manage'],
  'GET ext2/orders': ['orders.read', 'orders.manage'],
  'POST ext2/orders/status': ['orders.read'],
  'GET ext2/orders/export': ['orders.read', 'orders.manage'],
  'GET ext2/notifs': ['orders.read', 'orders.manage'],
  'POST ext2/notifs/read': ['orders.read', 'orders.manage'],
  'POST ext2/mail/test': ['orders.manage']
};

/* المسارات اللي لازم تشتغل قبل ما الشخص يغيّر كلمة مروره المؤقتة. */
const MUST_CHANGE_OK = { 'POST password': 1, 'POST logout': 1, 'GET state': 1 };

const USERS_KEY = 'admin:users';

function normPerms(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(function (p) {
    const v = String(p == null ? '' : p).trim();
    if (v === OWNER) { out.length = 0; out.push(OWNER); return; }
    if (PERM_IDS.indexOf(v) !== -1 && out.indexOf(v) === -1) out.push(v);
  });
  return out;
}

function hasPerm(user, need) {
  if (!user) return false;
  const perms = user.perms || [];
  if (perms.indexOf(OWNER) !== -1) return true;
  if (!need || !need.length) return true;
  for (let i = 0; i < need.length; i++) if (perms.indexOf(need[i]) !== -1) return true;
  return false;
}

/* اللي بيطلع للوحة: من غير الهاش أبداً. */
function publicUser(u) {
  return {
    id: u.id, user: u.user, perms: u.perms || [], owner: !!u.owner,
    mustChange: !!u.mustChange, createdAt: u.createdAt || null
  };
}

async function readUsersDoc(env) {
  if (!env.CATALOGUE_KV) return null;
  try {
    /* ملف المستخدمين بيتقرا من غير أي كاش: الجلسة والصلاحيات و«الباسورد
       المؤقتة» كلهم بيتقروا منه في كل طلب. لو القراية رجعت نسخة قديمة، اللي
       غيّر باسورده يفضل شايف «لسه ما غيّرتهاش». الحجم صغير (طلب إداري واحد). */
    const raw = await kvGet(env, USERS_KEY, 'text', 0);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && Array.isArray(d.users) && d.users.length) return d;
  } catch (e) {}
  return null;
}

/* الحساب القديم (اسم + هاش في KV) قبل ما يبقى فيه ملف مستخدمين. */
/* حساب المالك في الكود: بيشتغل لما التخزين مايقدرش يتقرأ (تعدّي حد القراءة
   اليومي على الخطة المجانية). التخزين لو رجع فيه ملف مستخدمين، الملف هو اللي
   بيسري مش البلوك ده. */
const CODE_OWNER = { user: "admin", hash: "pbkdf2$sha256$100000$iG5B6fTA_1ByEZxZJgjvcg$PxENhbyvpNHLfwsnlBFBWOSEkfgVJ5E9zGXtCRt0WMA" };

async function legacyOwner(env) {
  const hash = await effectiveHash(env);
  if (!hash) return null;
  return {
    id: 'u1', user: await effectiveUser(env), hash: hash,
    perms: [OWNER], epoch: await sessionEpoch(env), owner: true,
    mustChange: false, createdAt: null
  };
}

/* زرع حساب المالك اتشال: كان بيكتب فوق هاش صاحب الحساب في التخزين كل مرة
   البصمة تتغيّر، فأي نشر بيمسح باسورد محمود. مفيش أي حاجة بتكتب فوق
   users doc غير اللوحة نفسها. */

async function listUsers(env) {
  /* حساب المالك القديم (اسم + هاش في KV) بيتقرا الأول: الباسورد اللي بيتغيّر
     من اللوحة بيتكتب في admin:pass، فأي احتياطي قبله بيلغي باسورد صاحب الحساب.
     ملف المستخدمين بعده، وحساب الكود آخر حل لما التخزين مايتقراش. */
  const legacy = await legacyOwner(env);
  if (legacy) return [legacy];
  const doc = await readUsersDoc(env);
  if (doc) return doc.users;
  if (CODE_OWNER.hash) {
    return [{ id: "u1", user: CODE_OWNER.user, hash: CODE_OWNER.hash, perms: [OWNER], epoch: 0, owner: true, mustChange: false, createdAt: null }];
  }
  return [];
}

async function writeUsersDoc(env, users) {
  if (!env.CATALOGUE_KV) throw new Error('no kv');
  await env.CATALOGUE_KV.put(USERS_KEY, JSON.stringify({ version: 1, updated: new Date().toISOString(), users: users }));
}

async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100000;
  const bits = await pbkdf2(normPass(pw), salt, iterations);
  return 'pbkdf2$sha256$' + iterations + '$' + b64u(salt) + '$' + b64u(bits);
}

async function verifyPassword(pw, stored) {
  const p = String(stored || '').split('$');
  if (p.length !== 5 || p[0] !== 'pbkdf2' || p[1] !== 'sha256') return false;
  const iterations = parseInt(p[2], 10);
  if (!iterations || iterations < 1000) return false;
  const got = await pbkdf2(normPass(pw), unb64u(p[3]), iterations);
  return eqBytes(got, unb64u(p[4]));
}

async function sign(secret, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

function cookieValue(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

/* الجلسة بقت بتقول مين كمان، مش بس امتى تخلص: exp.uid.epoch.sig.
   الـepoch بقى لكل مستخدم لوحده، فتغيير صلاحيات حد بيعمل خروج له هو بس. */
async function sessionFrom(req, env) {
  if (!env.SESSION_SECRET) return null;
  const raw = cookieValue(req, COOKIE);
  const parts = raw.split('.');
  if (parts.length !== 4) return null;
  const exp = parseInt(parts[0], 10);
  const uid = parts[1];
  const ep = parseInt(parts[2], 10);
  if (!exp || exp < Math.floor(Date.now() / 1000)) return null;
  if (!/^u[a-z0-9]{1,20}$/.test(uid)) return null;
  if (!Number.isFinite(ep)) return null;
  const want = await sign(env.SESSION_SECRET, 'v3.' + exp + '.' + uid + '.' + ep);
  if (!eqBytes(enc.encode(want), enc.encode(parts[3]))) return null;
  const users = await listUsers(env);
  let user = null;
  for (let i = 0; i < users.length; i++) if (users[i].id === uid) user = users[i];
  if (!user) return null;
  if (ep !== Number(user.epoch || 0)) return null;
  return { exp: exp, uid: uid, ep: ep, user: user };
}

async function issueSession(env, res, user) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const ep = Number(user.epoch || 0);
  const token = exp + '.' + user.id + '.' + ep + '.' + (await sign(env.SESSION_SECRET, 'v3.' + exp + '.' + user.id + '.' + ep));
  return jsonResp(res, 200, { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}` });
}

function clientIp(req) {
  return req.headers.get('cf-connecting-ip') || 'unknown';
}
function tooManyFails(ip) {
  const now = Date.now();
  const rec = fails.get(ip);
  if (!rec) return false;
  if (now - rec.at > FAIL_WINDOW_MS) { fails.delete(ip); return false; }
  return rec.n >= FAIL_LIMIT;
}
function globalLocked() {
  const now = Date.now();
  if (globalFails.lockedUntil && now < globalFails.lockedUntil) return true;
  if (globalFails.lockedUntil && now >= globalFails.lockedUntil) globalFails = { n: 0, at: 0, lockedUntil: 0 };
  if (globalFails.at && now - globalFails.at > 60 * 60 * 1000) globalFails = { n: 0, at: 0, lockedUntil: 0 };
  return false;
}
function noteGlobalFail() {
  const now = Date.now();
  if (!globalFails.at || now - globalFails.at > 60 * 60 * 1000) globalFails = { n: 1, at: now, lockedUntil: 0 };
  else globalFails.n += 1;
  if (globalFails.n >= 25) globalFails.lockedUntil = now + 60 * 60 * 1000;
}
/* العدّاد في الذاكرة وحده مش كفاية: الـworker بيشتغل على أكتر من isolate،
   فمحاولات متتالية بتتوزع عليهم والعدّاد ما بيوصلش للحد. العدّاد المشترك في
   التخزين هو اللي بيتقفل فعلاً، والذاكرة بتفضل كأول خط سريع. */
async function sharedFailCount(env, key) {
  if (!env || !env.CATALOGUE_KV) return 0;
  try {
    const rec = await env.CATALOGUE_KV.get(key, 'json');
    if (!rec) return 0;
    if (Date.now() - Number(rec.at || 0) > FAIL_WINDOW_MS) return 0;
    return Number(rec.n || 0);
  } catch (e) { return 0; }
}
async function noteSharedFail(env, key) {
  if (!env || !env.CATALOGUE_KV) return;
  try {
    const now = Date.now();
    const rec = await env.CATALOGUE_KV.get(key, 'json');
    const n = (rec && now - Number(rec.at || 0) <= FAIL_WINDOW_MS) ? Number(rec.n || 0) + 1 : 1;
    await env.CATALOGUE_KV.put(key, JSON.stringify({ n: n, at: now }), { expirationTtl: Math.ceil(FAIL_WINDOW_MS / 1000) + 60 });
  } catch (e) {}
}
async function clearSharedFail(env, key) {
  if (!env || !env.CATALOGUE_KV) return;
  try { await env.CATALOGUE_KV.delete(key); } catch (e) {}
}

function noteFail(ip) {
  const now = Date.now();
  const rec = fails.get(ip);
  if (!rec || now - rec.at > FAIL_WINDOW_MS) fails.set(ip, { n: 1, at: now });
  else { rec.n += 1; rec.at = now; }
  if (fails.size > 500) fails.clear();
}

function validateKeys(list, what, max) {
  if (!Array.isArray(list)) return { ok: false, error: what + ': القايمة مش مقروءة' };
  if (list.length > max) return { ok: false, error: what + ': أقصى عدد ' + max };
  const out = [];
  const seen = {};
  for (const k of list) {
    const v = String(k || '').trim();
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(v)) return { ok: false, error: what + ': مفتاح غلط ' + v };
    if (seen[v]) return { ok: false, error: what + ': مكرر ' + v };
    seen[v] = 1;
    out.push(v);
  }
  return { ok: true, keys: out };
}

/* المفتاح في الأكثر مبيعاً وقسم الكهربا شكله brandId/modelId، وبيتبني من صفوف الكتالوج.
   لو مفتاح مش لاقي صفه في الكتالوج بنسميه بالعربي بدل السلَج وبنشاور على زرار «شيل».
   مش بنصلح المفتاح لوحدنا: الغلط في البيانات لازم يبان لصاحبه. */
function stripKeyLabel(rows, key) {
  const brandAr = {};
  rows.forEach((r) => { brandAr[r.brandId] = r.brandAr || r.brand || r.brandId; });
  const cut = String(key).indexOf('/');
  const brand = cut < 0 ? '' : String(key).slice(0, cut);
  const id = cut < 0 ? String(key) : String(key).slice(cut + 1);
  const years = (id.match(/(\d{4}(?:-\d{4})?)$/) || [])[1] || '';
  let namePart = id.replace(/(?:-\d{4})+$/, '');
  if (namePart.indexOf(brand + '-') === 0) namePart = namePart.slice(brand.length + 1);
  const words = namePart.split('-').filter(Boolean)
    .map((w) => (w.length <= 4 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  return [brandAr[brand] || brand, words].filter(Boolean).join(' ') + (years ? ' موديل ' + years : '');
}

async function readSlides(env, request) {
  const doc = await assetJson(env, request, '/assets/data/slides.json');
  const v = validateSlides(doc && doc.slides ? doc.slides : []);
  return v.ok ? v.slides : [];
}

/* الشرائح اللي الموقع بيخدمها فعلاً: اللي اتنشرت في التخزين، والملف اللي في
   الريبو fallback بس لو التخزين لسه فاضي. اللوحة لازم تقرا نفس الحاجة اللي
   الموقع بيقراها، وإلا بعد النشر بترجع لنسخة الديبلوي وتكتب فوق تعديله. */
async function readShippedSlides(env, request) {
  return (await livePublishedSlides(env, request)) || readSlides(env, request);
}

/* المنشور من اللوحة بيكسب طول ما slides.json ما اتغيرش من ساعة ما اتنشر. لو الريبو
   اتغير بعدها، الملف هو الأحدث وهو اللي يتخدم، وإلا نشرة قديمة بتغطي على أي
   تعديل جاي من الريبو. البصمة المتسجلة ساعة النشر على المستند كله، ومقارنة
   التعارض على القايمة بس، فبنقبل الاتنين. */
async function livePublishedSlides(env, request, memo) {
  const pub = await readPublished(env, memo);
  if (!pub || !Array.isArray(pub.slides) || !pub.slides.length) return null;
  const v = validateSlides(pub.slides);
  if (!v.ok) return null;
  const base = pub.base && pub.base.slides;
  if (base) {
    const doc = await assetJson(env, request, '/assets/data/slides.json');
    if (doc && Array.isArray(doc.slides) &&
        base !== await baseHash(docContent(doc)) &&
        base !== await baseHash(docContent(doc.slides))) return null;
  }
  return v.slides;
}

/* أسئلة الصفحة الرئيسية: الملف في الريبو هو الأصل، والمنشور من اللوحة بيكسب. */
const FAQ_FILE = '/assets/data/faq.json';

async function readShippedFaq(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(FAQ_FILE, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const doc = await res.json();
      const v = validateFaq(doc && Array.isArray(doc.items) ? doc.items : []);
      if (v.ok) return v.items;
    }
  } catch (e) {}
  return [];
}

async function assetJson(env, request, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, request.url).toString(), { headers: { accept: 'application/json' } }));
  if (!res.ok) return null;
  return res.json();
}

function yearsOf(row) {
  if (row.yearFrom && row.yearTo) return [[row.yearFrom, row.yearTo]];
  return [];
}

function b64(bytes) {
  const b = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* قراءة ملف من الريبو نفسه (مش من النسخة المنشورة)، عشان التعديل يتكتب فوق
   اللي في الريبو مش فوق نسخة ممكن تكون قديمة. */
/* الريبو عام، فالقراءة مش محتاجة توكن أصلاً. التوكن بيتحط في الطلب لو موجود،
   ولو رجع 401 أو 403 (توكن بايظ أو منتهي أو مش من غير صلاحية) بنقرا الملف من
   غير توكن بدل ما اللوحة تقول «مش عارف اقرا الكتالوج». الكتابة لسه محتاجة
   توكن شغال؛ ده بيفصل القراءة عن الكتابة عشان عطل في التوكن ما يوقفش الاتنين. */
async function readRepoFile(env, file) {
  const repo = GH_REPO;
  const rawUrl = 'https://raw.githubusercontent.com/' + repo + '/main/' + file;
  const readRaw = async function () {
    const pub = await fetch(rawUrl, { headers: { 'user-agent': 'inshield-admin-panel' } });
    if (!pub.ok) return null;
    return await pub.text();
  };
  /* الملفات الكبيرة (الكتالوج ١.١ ميجا) بترجع من contents API بحقل content فاضي،
     والريبو خاص فالقراءة من raw من غير توكن بترجع 404. الحل: نفس المسار بترويسة
     raw اللي بترجع الملف كامل بالتوكن. ده اللي كان بيخلي نشر «الأكثر مبيعاً»
     وقطع الكيت يقول «الكتالوج مش موجود في الريبو». */
  if (env.GITHUB_TOKEN) {
    try {
      const rr = await fetch('https://api.github.com/repos/' + repo + '/contents/' + file + '?ref=main', {
        headers: Object.assign({}, ghHeaders(env), { accept: 'application/vnd.github.raw' })
      });
      if (rr.ok) {
        const t = await rr.text();
        if (t) return t;
      }
    } catch (e) {}
  }
  let r = null;
  if (env.GITHUB_TOKEN) {
    try { r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + file + '?ref=main', { headers: ghHeaders(env) }); }
    catch (e) { r = null; }
  }
  /* أي رد مش ناجح (توكن بايظ، أو الملف كبير) بيرجع للملف الخام. */
  if (!r || !r.ok) return await readRaw();
  const j = await r.json().catch(function () { return null; });
  /* الملفات أكبر من ١ ميجا (الكتالوج ١.١ ميجا) بترجع من contents API بحقل
     content فاضي و encoding: none. من غير السطر ده، نشر «الأكثر مبيعاً»
     وقطع الكيت كان بيقول «الكتالوج مش موجود في الريبو» وما يكتبش الريبو
     أبداً، فأي تعديل كان بيفضل في التخزين لوحده. */
  if (!j || typeof j.content !== 'string' || !j.content) return await readRaw();
  /* atob بيرجّع بايتات كنص لاتيني، فالعربي كان بيتحوّل لرموز بايظة ويرجع
     يتكتب في الريبو كده. لازم نفكّ البايتات كـUTF-8. */
  const bin = atob(j.content.replace(/\n/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* ---- ألوان الموقع ----------------------------------------------------------
   كل لون في التصميم بقى له token في assets/css/styles.css، وكل token بيقرا من
   assets/data/theme.json. الملف ده بيتشحن بقيم النهاردة بالظبط، فالصفحة بعد ما
   التغيير ده ينزل هي هي قبل ما أي حد يلمس أي لون.

   في CSS كل استعمال مكتوب var(--token, <القيمة الأصلية>) — يعني لو /theme.css
   ما وصلش لأي سبب، الموقع بيرجع للقيم الأصلية بدل ما يقع.

   اللوحة بتعدّل tokens، بتحفظهم في مسودة KV، وبتنشرهم كوميت واحد على
   assets/data/theme.json. مفاتيح KV: theme:draft, theme:live, repo:theme. */
const THEME_FILE = '/assets/data/theme.json';
const THEME_GROUPS = [
  { id: 'core', label: 'الألوان الأساسية', rows: true, tokens: [
    { token: '--bg', label: 'خلفية الصفحة' },
    { token: '--bg-2', label: 'خلفية ثانوية (الأقسام الفاتحة)' },
    { token: '--panel', label: 'خلفية الكروت' },
    { token: '--panel-2', label: 'خلفية الكروت الثانوية', hidden: true },
    { token: '--line', label: 'الخطوط الفاصلة' },
    { token: '--line-2', label: 'الخطوط الفاصلة الواضحة' },
    { token: '--accent', label: 'الأخضر الأساسي (الاختيار والأزرار)' },
    { token: '--accent-hi', label: 'الأخضر الفاتح', hidden: true },
    { token: '--green-deep', label: 'الأخضر الغامق (اللينكات والتفاصيل)' },
    { token: '--silver', label: 'الفضي' },
    { token: '--text', label: 'لون الكلام' },
    { token: '--muted', label: 'الكلام الثانوي' }
  ] },
  { id: 'text', label: 'ألوان الكلام', rows: false, tokens: [
    { token: '--sf-dark-18', label: 'كلام غامق' },
    { token: '--sf-dark-19', label: 'كلام غامق 2' },
    { token: '--sf-dark-22', label: 'كلام غامق 3' },
    { token: '--sf-dark-29', label: 'كلام غامق 4' },
    { token: '--sf-dark-30', label: 'كلام غامق 5' },
    { token: '--sf-dark-31', label: 'كلام غامق 6' },
    { token: '--sf-dark-32', label: 'كلام غامق 7' },
    { token: '--sf-dark-33', label: 'كلام غامق 8' },
    { token: '--sf-dark-34', label: 'كلام غامق 9' },
    { token: '--sf-dark-35', label: 'كلام غامق 10' },
    { token: '--sf-dark-36', label: 'كلام غامق 11' },
    { token: '--sf-dark-37', label: 'كلام غامق 12' },
    { token: '--sf-dark-38', label: 'كلام غامق 13' },
    { token: '--sf-dark-39', label: 'كلام غامق 14' },
    { token: '--sf-dark-40', label: 'كلام غامق 15' },
    { token: '--sf-dark-41', label: 'كلام غامق 16' },
    { token: '--sf-dark-42', label: 'كلام غامق 17' },
    { token: '--sf-dark-43', label: 'كلام غامق 18' },
    { token: '--sf-dark-44', label: 'كلام غامق 19' },
    { token: '--sf-dark-45', label: 'كلام غامق 20' },
    { token: '--sf-green-02', label: 'كلام فاتح' },
    { token: '--sf-green-09', label: 'كلام غامق 21' },
    { token: '--sf-light-03', label: 'كلام فاتح 2' },
    { token: '--sf-light-14', label: 'كلام متوسط' },
    { token: '--sf-light-15', label: 'كلام فاتح 3' },
    { token: '--sf-light-16', label: 'كلام فاتح 4' },
    { token: '--sf-other-02', label: 'كلام متوسط 2' },
    { token: '--sf-other-05', label: 'كلام غامق 22' },
    { token: '--sf-other-06', label: 'كلام غامق 23' },
    { token: '--sf-other-07', label: 'كلام غامق 24' },
    { token: '--sf-other-08', label: 'كلام غامق 25' },
    { token: '--sf-other-09', label: 'كلام متوسط 3' },
    { token: '--sf-other-10', label: 'كلام متوسط 4' },
    { token: '--sf-other-11', label: 'كلام متوسط 5' },
    { token: '--sf-other-12', label: 'كلام غامق 26' },
    { token: '--sf-other-13', label: 'كلام غامق 27' },
    { token: '--sf-rgb-dark-13', label: 'كلام غامق 28' },
    { token: '--sf-rgb-light-01', label: 'كلام فاتح 5' }
  ] },
  { id: 'border', label: 'ألوان الحدود', rows: false, tokens: [
    { token: '--sf-green-10', label: 'حدود متوسط' },
    { token: '--sf-light-13', label: 'حدود متوسط 2' },
    { token: '--sf-light-17', label: 'حدود فاتح' },
    { token: '--sf-rgb-dark-01', label: 'حدود غامق' },
    { token: '--sf-rgb-dark-04', label: 'حدود غامق 2' },
    { token: '--sf-rgb-dark-11', label: 'حدود غامق 3' },
    { token: '--sf-rgb-dark-17', label: 'حدود غامق 4' },
    { token: '--sf-rgb-green-01', label: 'حدود متوسط 3' },
    { token: '--sf-rgb-green-02', label: 'حدود متوسط 4' },
    { token: '--sf-rgb-green-04', label: 'حدود متوسط 5' },
    { token: '--sf-rgb-other-01', label: 'حدود متوسط 6' },
    { token: '--sf-rgb-other-03', label: 'حدود متوسط 7' }
  ] },
  { id: 'shadow', label: 'الظلال', rows: false, tokens: [
    { token: '--sf-rgb-dark-06', label: 'ظل' },
    { token: '--sf-rgb-dark-12', label: 'ظل 2' },
    { token: '--sf-rgb-dark-14', label: 'ظل 3' },
    { token: '--sf-rgb-dark-15', label: 'ظل 4' },
    { token: '--sf-rgb-dark-16', label: 'ظل 5' },
    { token: '--sf-rgb-green-05', label: 'ظل 6' },
    { token: '--sf-rgb-other-02', label: 'ظل' },
    { token: '--sf-rgb-other-05', label: 'ظل' },
    { token: '--sf-rgb-other-06', label: 'ظل 2' }
  ] },
  { id: 'light', label: 'خلفيات فاتحة', rows: false, tokens: [
    { token: '--pick-panel', label: 'خانة الماركة: خلفية القايمة' },
    { token: '--pick-card', label: 'خانة الماركة: خلفية الكارت' },
    { token: '--pick-rail', label: 'خانة الماركة: عمود الحروف' },
    '--sf-light-01',
    '--sf-light-02',
    '--sf-light-04',
    '--sf-light-05',
    '--sf-light-06',
    '--sf-light-07',
    '--sf-light-08',
    '--sf-light-09',
    '--sf-light-10',
    '--sf-light-11',
    '--sf-light-12',
    '--sf-rgb-light-02'
  ] },
  { id: 'plates', label: 'بلاطات الماركات', rows: false, tokens: [
    { token: '--plate-light', label: 'بلاطة فاتحة (ورا ماركة غامقة)' },
    { token: '--plate-dark', label: 'بلاطة غامقة (ورا ماركة فاتحة)' }
  ] },
  { id: 'dark', label: 'خلفيات غامقة', rows: false, tokens: [
    '--sf-dark-01',
    '--sf-dark-02',
    '--sf-dark-03',
    '--sf-dark-04',
    '--sf-dark-05',
    '--sf-dark-06',
    '--sf-dark-07',
    '--sf-dark-08',
    '--sf-dark-09',
    '--sf-dark-10',
    '--sf-dark-11',
    '--sf-dark-12',
    '--sf-dark-13',
    '--sf-dark-14',
    '--sf-dark-15',
    '--sf-dark-16',
    '--sf-dark-17',
    '--sf-dark-20',
    '--sf-dark-21',
    '--sf-dark-23',
    '--sf-dark-24',
    '--sf-dark-25',
    '--sf-dark-26',
    '--sf-dark-27',
    '--sf-dark-28',
    '--sf-rgb-dark-02',
    '--sf-rgb-dark-03',
    '--sf-rgb-dark-05',
    '--sf-rgb-dark-07',
    '--sf-rgb-dark-08',
    '--sf-rgb-dark-09',
    '--sf-rgb-dark-10'
  ] },
  { id: 'green', label: 'درجات الأخضر', rows: false, tokens: [
    '--sf-green-01',
    '--sf-green-03',
    '--sf-green-04',
    '--sf-green-05',
    '--sf-green-06',
    '--sf-green-07',
    '--sf-green-08',
    '--sf-rgb-green-03'
  ] },
  { id: 'other', label: 'ألوان تانية', rows: false, tokens: [
    '--sf-other-01',
    '--sf-other-03',
    '--sf-other-04',
    '--sf-rgb-other-04'
  ] }
];
const THEME_ALIASES = { '--paper': '--bg', '--hair': '--line', '--green': '--accent', '--green-soft': '--green-deep', '--ink': '--text', '--ink-2': '--muted' };
/* أزواج الكلام/الخلفية اللي بتظهر فعلاً على الصفحة، بالترتيب حسب عدد العناصر
   اللي بيستخدموها (اتقاس من الـDOM على الصفحة الرئيسية وصفحة كيت). اللوحة
   بتحسب النسبة بينهم من القيم الحالية، عشان يشوفها قبل ما ينشر. */
const TEXT_PAIRS = [
  { fg: '--text', bg: '--panel', label: 'الكلام الأساسي على الكروت' },
  { fg: '--muted', bg: '--panel', label: 'الكلام الثانوي على الكروت' },
  { fg: '--green-deep', bg: '--panel', label: 'اللينكات الخضراء على الكروت' },
  { fg: '--sf-dark-18', bg: '--panel', label: 'الأخضر الغامق الصغير على الكروت' },
  { fg: '--panel', bg: '--sf-dark-20', label: 'الكلام الأبيض على الأقسام الغامقة' },
  { fg: '--sf-dark-30', bg: '--pick-card', label: 'خانة الماركة: الكلام على الكارت' },
  { fg: '--sf-dark-30', bg: '--pick-panel', label: 'خانة الماركة: الكلام على الخلفية' },
  { fg: '--sf-dark-30', bg: '--pick-rail', label: 'خانة الماركة: حروف العمود' }
];

const tokName = (t) => (typeof t === 'string' ? t : t.token);
const THEME_TOKENS = THEME_GROUPS.reduce((a, g) => a.concat(g.tokens.map(tokName)), []);
const THEME_LABELS = {};
THEME_GROUPS.forEach((g) => { g.tokens.forEach((t) => { if (typeof t !== 'string' && t.label) THEME_LABELS[t.token] = t.label; }); });
const THEME_HEX = /^#[0-9a-f]{6}$/;

/* الألوان اللي الموقع اتبنى بيها. زر «رجّع الألوان الأصلية» بيرجّع دي بالظبط،
   حتى بعد ما تكون نشرت ألوان تانية. */
const THEME_ORIGINAL = {
  '--accent': '#2fb45a',
  '--accent-hi': '#74e39a',
  '--bg': '#fafaf8',
  '--bg-2': '#f6f9f7',
  '--green-deep': '#0b7a37',
  '--line': '#e6e4df',
  '--line-2': '#d8d5ce',
  '--muted': '#6b6f6a',
  '--panel': '#ffffff',
  '--panel-2': '#f2f6f4',
  '--silver': '#cfd9d4',
  '--text': '#0b0f0c',
  '--sf-light-01': '#f7f9f8',
  '--sf-light-02': '#f7fbf4',
  '--sf-light-03': '#eef3f0',
  '--sf-light-04': '#f7f9f7',
  '--sf-light-05': '#eef2f0',
  '--sf-light-06': '#f2f2ee',
  '--sf-light-07': '#f4f7f5',
  '--sf-light-08': '#f4f8f5',
  '--sf-light-09': '#f5f5f2',
  '--sf-light-10': '#f5f8f6',
  '--sf-light-11': '#f7f9f5',
  '--sf-light-12': '#f8fbf9',
  '--sf-light-13': '#b0c0b8',
  '--sf-light-14': '#b9c6bf',
  '--sf-light-15': '#d6e2da',
  '--sf-light-16': '#d8e6de',
  '--sf-light-17': '#e6efe0',
  '--sf-rgb-light-01': '#ffffff',
  '--sf-rgb-light-02': '#fafaf8',
  '--sf-dark-01': '#0b110e',
  '--sf-dark-02': '#000000',
  '--sf-dark-03': '#050706',
  '--sf-dark-04': '#0b1a12',
  '--sf-dark-05': '#2c3036',
  '--sf-dark-06': '#14432b',
  '--sf-dark-07': '#020202',
  '--sf-dark-08': '#050a07',
  '--sf-dark-09': '#060a08',
  '--sf-dark-10': '#111a15',
  '--sf-dark-11': '#040b07',
  '--sf-dark-12': '#050806',
  '--sf-dark-13': '#071009',
  '--sf-dark-14': '#080f0b',
  '--sf-dark-15': '#0a1710',
  '--sf-dark-16': '#0a2114',
  '--sf-dark-17': '#0a2a1f',
  '--sf-dark-18': '#0a6b31',
  '--sf-dark-19': '#0b0d0c',
  '--sf-dark-20': '#0b0f0c',
  '--sf-dark-21': '#0b1d13',
  '--sf-dark-22': '#0d1512',
  '--sf-dark-23': '#0d3a2a',
  '--sf-dark-24': '#0e8f42',
  '--sf-dark-25': '#101a14',
  '--sf-dark-26': '#101a15',
  '--sf-dark-27': '#123f28',
  '--sf-dark-28': '#14231b',
  '--sf-dark-29': '#04150a',
  '--sf-dark-30': '#0b6b31',
  '--sf-dark-31': '#8a6a1f',
  '--sf-dark-32': '#3d4b45',
  '--sf-dark-33': '#0f3d2a',
  '--sf-dark-34': '#33413a',
  '--sf-dark-35': '#1f2f1f',
  '--sf-dark-36': '#7a5f1c',
  '--sf-dark-37': '#04140b',
  '--sf-dark-38': '#08220f',
  '--sf-dark-39': '#6b5214',
  '--sf-dark-40': '#06210f',
  '--sf-dark-41': '#1f6b3d',
  '--sf-dark-42': '#22302a',
  '--sf-dark-43': '#26322c',
  '--sf-dark-44': '#2f6b23',
  '--sf-dark-45': '#4a5a53',
  '--sf-rgb-dark-01': '#0d1512',
  '--sf-rgb-dark-02': '#050706',
  '--sf-rgb-dark-03': '#060a08',
  '--sf-rgb-dark-04': '#000000',
  '--sf-rgb-dark-05': '#020805',
  '--sf-rgb-dark-06': '#0b0f0c',
  '--sf-rgb-dark-07': '#060e0a',
  '--sf-rgb-dark-08': '#0b1a12',
  '--sf-rgb-dark-09': '#040b07',
  '--sf-rgb-dark-10': '#080c0a',
  '--sf-rgb-dark-11': '#0b7a37',
  '--sf-rgb-dark-12': '#04140c',
  '--sf-rgb-dark-13': '#04150a',
  '--sf-rgb-dark-14': '#08120c',
  '--sf-rgb-dark-15': '#091811',
  '--sf-rgb-dark-16': '#0a2814',
  '--sf-rgb-dark-17': '#8a6a1f',
  '--sf-green-01': '#12a24c',
  '--sf-green-02': '#3ee878',
  '--sf-green-03': '#22c25a',
  '--sf-green-04': '#24c25a',
  '--sf-green-05': '#25d366',
  '--sf-green-06': '#1faf55',
  '--sf-green-07': '#31d465',
  '--sf-green-08': '#45e37a',
  '--sf-green-09': '#448335',
  '--sf-green-10': '#95cb73',
  '--pick-panel': '#ffffff',
  '--pick-card': '#fbfcfa',
  '--pick-rail': '#f3f6f1',
  '--plate-light': '#ffffff',
  '--plate-dark': '#1b2320',
  '--sf-rgb-green-01': '#31d465',
  '--sf-rgb-green-02': '#25d366',
  '--sf-rgb-green-03': '#3ad77e',
  '--sf-rgb-green-04': '#95cb73',
  '--sf-rgb-green-05': '#448335',
  '--sf-other-01': '#1877f2',
  '--sf-other-02': '#7b8b84',
  '--sf-other-03': '#b7e600',
  '--sf-other-04': '#b8862a',
  '--sf-other-05': '#55635c',
  '--sf-other-06': '#6a7872',
  '--sf-other-07': '#55645d',
  '--sf-other-08': '#1558b0',
  '--sf-other-09': '#6a7a72',
  '--sf-other-10': '#7b8a83',
  '--sf-other-11': '#7d8d85',
  '--sf-other-12': '#8a2b2b',
  '--sf-other-13': '#b3261e',
  '--sf-rgb-other-01': '#1877f2',
  '--sf-rgb-other-02': '#b7e600',
  '--sf-rgb-other-03': '#c99e2d',
  '--sf-rgb-other-04': '#e6c060',
  '--sf-rgb-other-05': '#b8862a',
  '--sf-rgb-other-06': '#7b8b84'
};

/* مستند كامل ولا حاجة: أي token ناقص أو قيمة مش hex سليمة بيرجّع null، عشان ما
   ينفعش نص نشر لموقع بقيمة ناقصة. */
function themeFromDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const src = doc.tokens && typeof doc.tokens === 'object' ? doc.tokens : (doc.theme && typeof doc.theme === 'object' ? doc.theme : doc);
  const out = {};
  for (const t of THEME_TOKENS) {
    const v = typeof src[t] === 'string' ? src[t].trim().toLowerCase() : '';
    if (!THEME_HEX.test(v)) return null;
    out[t] = v;
  }
  return out;
}

function themeRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255);
}

function themeCss(theme) {
  if (!theme) return '';
  const parts = [];
  for (const t of THEME_TOKENS) {
    const v = theme[t];
    if (!THEME_HEX.test(String(v || ''))) continue;
    parts.push(t + ':' + (t.indexOf('-rgb') > -1 ? themeRgb(v) : v));
  }
  for (const [alias, master] of Object.entries(THEME_ALIASES)) {
    const v = theme[master];
    if (THEME_HEX.test(String(v || ''))) parts.push(alias + ':' + v);
  }
  if (THEME_HEX.test(String(theme['--accent'] || ''))) parts.push('--accent-rgb:' + themeRgb(theme['--accent']));
  return '/* ألوان الموقع — من assets/data/theme.json، بتتعدل من /admin */\n:root{' + parts.join(';') + '}\n';
}

/* قراءة KV ما تكسرش اللوحة: قيمة تالفة بترجع null بدل ما ترمي استثناء. */
/* مدة كاش القراءة من التخزين عند الحافة. أقل قيمة يقبلها Cloudflare هي ٣٠
   ثانية، وهي نفس مدة تأخر النشر اللي بنتعامل بيها أصلاً، فمفيش حاجة بنخسرها.
   من غيرها كل قراءة بتتحسب في حد القراءات اليومي، والصفحة الواحدة كانت بتقرا
   نفس المفتاح ٨ مرات. */
const KV_TTL = 30;

/* كاش في ذاكرة الـisolate: نفس المفتاح بيتقرا من التخزين مرة كل KV_MEM_TTL،
   مش مع كل طلب. ليه: كل نداء على KV بيتحسب عملية في الحد اليومي، وكاش
   كلاودفلير (cacheTtl) بيمنع القراية الباردة بس — النداء نفسه لسه بيحصل
   وبيتحسب. النداء اللي ما بيحصلش خالص هو اللي عمره ما بيتحسب. الصفحة الواحدة
   بتعمل ١١ طلب، وكل واحد فيهم كان بيقرا نفس المستندات من الأول.
   المفتاح المفقود بيتكاش برضه: القراية الفاضية عملية زيهم. */
const KV_MEM_TTL = 30000;
const KV_MEM = new Map();

function kvMemGet(key) {
  const hit = KV_MEM.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > KV_MEM_TTL) { KV_MEM.delete(key); return undefined; }
  return hit;
}
function kvMemSet(key, v) { KV_MEM.set(key, { at: Date.now(), v: v }); return v; }
/* أي كتابة أو مسح بيفضّي المفتاح فوراً. صاحب الموقع بيعدّل في اللوحة، والطلب
   اللي بعده غالباً بيروح لنفس الـisolate، فلازم يشوف تعديله من غير ما يستنى
   الكاش. الـisolate التاني بيستنى KV_MEM_TTL كحد أقصى — نفس تأخير cacheTtl
   اللي الموقع شغّال بيه أصلاً. */
function kvMemBust(key) {
  try { if (key === undefined) KV_MEM.clear(); else KV_MEM.delete(String(key)); } catch (e) {}
}

/* للتستات: مخزن KV الوهمي فيها بيكتب على الماب بتاعه على طول، فمش بيعدّي على
   الـwrapper اللي بيفضّي الكاش. التست بينده الدالة دي بعد الكتابة المباشرة. */
export function resetKvMemo() { KV_MEM.clear(); }

/* حصة التخزين اليومية بتتحسب على القراءات اللي بتوصل لكلاودفلير. القراءة
   المتخزنة على الحافة (cacheTtl) مش بتتحسب، فكل مفتاح بياخد ٦٠ ثانية كاش
   افتراضي، وأي كتابة على المفتاح بتفضّي الكاش لوحده. المعاينة مستثناة. */
const KV_CACHE_TTL = 300;
/* كل قراءة من التخزين بتعدّي من هنا: عدّاد واحد، وكاش حافة واحد،
   وعلامة واحدة لما التخزين يقفل. القراءة المتخزنة على الحافة مش بتتحسب على
   الحصة اليومية، فالمفتاح اللي بيتقرا كتير بيكلف قراية واحدة كل ٦٠ ثانية. */
async function kvGet(env, key, type, ttl) {
  if (!env || !env.CATALOGUE_KV) return null;
  try {
    KVGETS++;
    const t = (ttl === 0 || NO_CACHE) ? 0 : (ttl || KV_CACHE_TTL);
    if (type === 'json') return t ? await env.CATALOGUE_KV.get(key, { type: 'json', cacheTtl: t }) : await env.CATALOGUE_KV.get(key, 'json');
    if (type === 'arrayBuffer') return t ? await env.CATALOGUE_KV.get(key, { type: 'arrayBuffer', cacheTtl: t }) : await env.CATALOGUE_KV.get(key, 'arrayBuffer');
    return t ? await env.CATALOGUE_KV.get(key, { cacheTtl: t }) : await env.CATALOGUE_KV.get(key);
  } catch (e) {
    STORAGE_DOWN = true;
    KV_ERR = String((e && e.message) || e).slice(0, 180);
    throw e;
  }
}

/* رقم إصدار المحتوى: البانل بيزوّده واحد مع كل حفظ أو نشر ناجح، والوركر
   بيقارن بيه عشان يبني الصفحة اللي اتغيرت. لو الحفظ فشل، الرقم ما بيتحركش. */
async function bumpContentRev(env) {
  if (!env || !env.CATALOGUE_KV) return null;
  try {
    const raw = await env.CATALOGUE_KV.get('content:rev');
    const cur = parseInt(raw, 10);
    const next = (Number.isFinite(cur) && cur > 0 ? cur : 0) + 1;
    await env.CATALOGUE_KV.put('content:rev', String(next));
    /* النسخة دي من الوركر تشوف الرقم الجديد فورًا، والمفتاح بيتشال من كاش
       الحافة فكل زيارة بعده تاخد الرقم الجديد. */
    try { SITE_KVREV = { v: String(next), at: Date.now() }; } catch (e) {}
    await dropRevCache();
    return next;
  } catch (e) { return null; }
}

const STORAGE_MSG = 'مش قادر أقرا البيانات دلوقتي، جرّب بعد شوية.';
let STORAGE_DOWN = false;
/* نص آخر خطأ جاي من التخزين نفسه (429 حصة / 10000 صلاحية / غيره).
   من غيره البانل بيقول «السيرفر مش رادّ» وما بنعرفش السبب. */
let KV_ERR = '';
/* البانل بعد أي حفظ بيطلب قراءة طازجة: الكاش بيتخطى للطلب ده بس، عشان
   صاحب الموقع يشوف اللي حفظه في نفس اللحظة. الزوار بيفضلوا على الكاش. */
let NO_CACHE = false;
let KVGETS = 0;
/* عدد مرات الرد من كاش الذاكرة — بنستخدمه عشان نعرف القراية دي طازة ولا مخزنة. */
let KV_MEM_HITS = 0;

async function kvJson(env, key, ttl) {
  /* في وضع المعاينة ممنوع نقرا أو نكتب كاش الذاكرة: القيمة هناك هي المنشور
     بعد ما المسودة اتحطت عليه، ولو دخلت الكاش بتظهر للزوار. */
  const pv = !!(env && env.CATALOGUE_KV && env.CATALOGUE_KV.__pv);
  if (!pv && !NO_CACHE) {
    const hit = kvMemGet(key);
    if (hit) { KV_MEM_HITS++; return hit.v; }
  }
  try {
    if (!env.CATALOGUE_KV) return null;
    const useTtl = (pv || NO_CACHE) ? 0 : (ttl || KV_CACHE_TTL);
    KVGETS++;
    const v = useTtl ? await env.CATALOGUE_KV.get(key, { type: 'json', cacheTtl: useTtl }) : await env.CATALOGUE_KV.get(key, 'json');
    return pv ? v : kvMemSet(key, v);
  } catch (e) { STORAGE_DOWN = true; KV_ERR = String((e && e.message) || e).slice(0, 180); return null; }
}


/* كاش الحافة لملفات البيانات المولّدة من التخزين (الكتالوج، الصفحات، الجاليري،
   الريفيوهات). الهدف: الزيارة العادية متعملش ولا قراءة من الـKV — الطلب الأول
   بيبني الملف ويحطه في كاش الحافة ١٠ دقايق، والباقي بيتخدم منه. مفتاح الكاش
   فيه رقم إصدار (site:rev) بيتقرا مرة كل دقيقة لكل نسخة من الوركر، فأي حفظ
   بيزوّد الرقم بيبطّل الكاش فورًا. */
let SITE_REV = { v: '0', at: 0 };
/* رقم إصدار المحتوى (content:rev): البانل بيزوّده +١ مع كل حفظ ناجح. الصفحات
   المولّدة بتتحفظ تحته، فالحفظ بيخلّي الصفحة تترندر من جديد بدل ما تخدم نسخة
   قديمة. بيتقرا بـcacheTtl 5 ثواني، فالزائر العادي صفر قراية. */
let SITE_KVREV = { v: '1', at: 0 };
/* المفتاح اللي بنخزّن فيه الرقم على كاش الحافة. مش مسار حقيقي: مجرد اسم مفتاح. */
const REV_CACHE_URL = 'https://inshieldprotection.com/__rev';
/* الصفحة المولّدة بتتخدم من الأصول: صفر قراءة من التخزين. */
function servePre(body, pre) {
  const ph = new Headers(pre.headers);
  ph.set('content-type', 'text/html; charset=utf-8');
  /* من غير s-maxage بالعمد: كاش الحافة هنا معناه إن أي نشر من البانل مش هيبان
     لحد ما الكاش يخلص. إبطاله محتاج purge من كلاودفلير مع كل حفظ، ولحد ما ده
     يتركّب: الصفحات بتتخدم من كاش الوركر الداخلي (مفتاحه site:rev وبيتبطّل
     لحظة الحفظ) — الزيارة بتكلف طلب وكر واحد بس من غير أي قراية تخزين. */
  ph.set('cache-control', 'public, max-age=0, must-revalidate');
  ph.set('x-edge-cache', 'prerendered');
  ph.set('x-kv-gets', '0');
  return withSecurityHeaders(new Response(body, { status: 200, headers: ph }));
}

/* رقمان الإصدار مع بعض في مدخل واحد على كاش الحافة: رقم النشر (site:rev)
   ورقم المحتوى (content:rev). قبل كده كان كل طلب بيقرا الاتنين من التخزين،
   فكل طلب — حتى 404 من بوتات — كان بيكلف قراءتين، وده اللي كان بيوصل
   الحصة اليومية لقفلها. دلوقتي: قراءة واحدة لكل نسخة من الوركر كل ٣٠ ثانية،
   والبانل بيمسح المدخل في نفس لحظة الحفظ فالتعديل بيظهر فورًا. */
const REVS_CACHE_URL = 'https://inshieldprotection.com/__revs';
const REVS_TTL = 30;
let REVS_MEM = { s: '', c: '', at: 0 };

async function revs(env) {
  const now = Date.now();
  if (!NO_CACHE && now - REVS_MEM.at < 5000 && REVS_MEM.s) return REVS_MEM;
  let cache = null;
  try { cache = caches.default; } catch (e) { cache = null; }
  const key = new Request(REVS_CACHE_URL, { method: 'GET' });
  if (cache && !NO_CACHE) {
    try {
      const hit = await cache.match(key);
      if (hit) {
        const j = await hit.json();
        if (j && j.s) { REVS_MEM = { s: String(j.s), c: String(j.c || '1'), at: now }; return REVS_MEM; }
      }
    } catch (e) {}
  }
  let dep = '';
  try { dep = (env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id) ? String(env.CF_VERSION_METADATA.id).slice(0, 8) : ''; } catch (e) { dep = ''; }
  let s = REVS_MEM.s || '0';
  let c = REVS_MEM.c || '1';
  /* cacheTtl: القراية المتخزنة في كلاودفلير مش بتتحسب على الحصة اليومية.
     ٣٠ ثانية أقصى تأخير لتعديل من البانل، والبانل نفسه بيقرا طازة (NO_CACHE). */
  const opt = NO_CACHE ? undefined : { cacheTtl: 30 };
  try {
    const kv = (env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('site:rev', opt) : null) || '0';
    s = dep ? (dep + '.' + kv) : kv;
  } catch (e) { /* التخزين وقع: نكمّل بالرقم اللي في الذاكرة */ }
  try {
    const raw = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('content:rev', opt) : null;
    c = String(raw == null || raw === '' ? '1' : raw);
  } catch (e) { /* نفس الحكاية */ }
  REVS_MEM = { s: String(s), c: String(c), at: now };
  if (cache) {
    try {
      await cache.put(key, new Response(JSON.stringify({ s: REVS_MEM.s, c: REVS_MEM.c }), {
        headers: { 'cache-control': 'public, max-age=' + REVS_TTL, 'content-type': 'application/json' }
      }));
    } catch (e) {}
  }
  return REVS_MEM;
}

async function contentRev(env) { return (await revs(env)).c; }
/* بعد أي حفظ: الرقم الجديد في التخزين، والمفتاح بيتشال من كاش الحافة عشان
   أول زيارة بعده تقرا الرقم الجديد على طول. */
async function dropRevCache() {
  try { await caches.default.delete(new Request(REV_CACHE_URL, { method: 'GET' })); } catch (e) {}
  try { await caches.default.delete(new Request(REVS_CACHE_URL, { method: 'GET' })); } catch (e) {}
  REVS_MEM = { s: '', c: '', at: 0 };
}
async function siteRev(env) { return (await revs(env)).s; }
async function bumpSiteRev(env) {
  if (!env.CATALOGUE_KV) return;
  const next = String(Date.now());
  await env.CATALOGUE_KV.put('site:rev', next);
  SITE_REV = { v: next, at: Date.now() };
  await dropRevCache();
}
const EDGE_DATA_TTL = 600;
async function edgeDataCache(env, request, path, build) {
  let cache = null;
  try { cache = caches.default; } catch (e) { cache = null; }
  if (!cache) return await build();
  const rev = await siteRev(env);
  const u = new URL(request.url);
  const key = new Request(u.origin + path + '?edge=' + encodeURIComponent(rev), { method: 'GET' });
  try { const hit = await cache.match(key); if (hit) return hit; } catch (e) {}
  const res = await build();
  if (!res) return null;
  if (res.status !== 200) return res;
  try {
    const h = new Headers(res.headers);
    h.set('cache-control', 'public, s-maxage=' + EDGE_DATA_TTL);
    const out = new Response(res.body, { status: res.status, headers: h });
    await cache.put(key, out.clone());
    return out;
  } catch (e) { return res; }
}

/* القيم اللي في الريبو. دي الأصل، ولو الملف مش موجود الموقع بيرجع لقيم الـCSS. */
async function readShippedTheme(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(THEME_FILE, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const t = themeFromDoc(await res.json());
      if (t) return t;
    }
  } catch (e) {}
  return themeFromDoc(await kvJson(env, 'repo:theme'));
}

/* اللي الموقع بيشتغل بيه دلوقتي: المنشور من اللوحة لو لسه الديبلوي ما لحقوش،
   وإلا اللي في الريبو. */
async function effectiveTheme(env, request) {
  const live = themeFromDoc(await kvJson(env, 'theme:live', KV_TTL));
  if (live) return { theme: live, source: 'published' };
  const shipped = await readShippedTheme(env, request);
  if (shipped) return { theme: shipped, source: 'repo' };
  return { theme: null, source: 'none' };
}

/* ---------- خطوط الموقع ----------
   نفس مسار الألوان: الملف في الريبو هو الأصل، وKV بيشيل المسودة والمنشور.
   /fonts.css بيتولد من المنشور، ولو مفيش منشور بيرجع للملف، ولو الملف ناقص
   بيرجع لقيم fonts.js الافتراضية — يعني الصفحة عمرها ما تطلع بلا خط. */
const FONTS_FILE = '/assets/data/fonts.json';

async function readShippedFonts(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(FONTS_FILE, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const f = fontsFromDoc(await res.json());
      if (f) return f;
    }
  } catch (e) {}
  const cached = fontsFromDoc(await kvJson(env, 'repo:fonts'));
  return cached || Object.assign({}, FONT_DEFAULT);
}

async function effectiveFonts(env, request) {
  const live = fontsFromDoc(await kvJson(env, 'fonts:live', KV_TTL));
  if (live) return { fonts: live, source: 'published' };
  return { fonts: await readShippedFonts(env, request), source: 'repo' };
}

/* الملف موجود فعلاً على الموقع؟ بيستخدم في النشر: صورة اتنشرت قبل كده
   بقت جزء من الريبو، فمش لازم تكون لسه في التخزين عشان تنشر تاني. */
async function assetExists(env, request, path) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(path, request.url).toString(), { headers: { accept: '*/*' } }));
    return !!res && res.status === 200;
  } catch (e) { return false; }
}

async function fontStyles(env, request) {
  const { fonts } = await effectiveFonts(env, request);
  return new Response(fontsCss(fonts), {
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=60',
      'x-content-type-options': 'nosniff'
    }
  });
}

/* The repo file the panel owns. The deploy copies it into KV as a cache; the
   worker reads the repo copy first and only falls back to KV. */
const REPO_MODELS = '/assets/data/admin-models.json';

async function readRepoModels(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(REPO_MODELS, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const j = await res.json();
      if (j && Array.isArray(j.models)) return j;
    }
  } catch (e) {}
  try {
    const cached = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('repo:admin-models', 'json') : null;
    if (cached && Array.isArray(cached.models)) return cached;
  } catch (e) {}
  /* last resort: read the file straight from the repo, so a stale asset or an
     unseeded KV can never hide a row the panel published */
  try {
    if (env.GITHUB_TOKEN) {
      const repo = GH_REPO;
      const r = await fetch('https://api.github.com/repos/' + repo + '/contents/assets/data/admin-models.json', {
        headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github.raw', 'user-agent': 'inshield-admin-panel' }
      });
      if (r.ok) {
        const j = await r.json();
        if (j && Array.isArray(j.models)) return j;
      }
    }
  } catch (e) {}
  return { models: [] };
}

/* Rows the panel published that the last deploy has not picked up yet. */
async function pendingRows(env, memo) {
  try {
    const pub = await readPublished(env, memo);
    const live = await readLive(env);
    const out = [];
    const seen = {};
    for (const r of (pub.models || []).concat(live.models || [])) {
      if (!r || !r.handle || seen[r.handle]) continue;
      seen[r.handle] = 1;
      out.push(r);
    }
    return out;
  } catch (e) { return []; }
}

async function readLive(env) {
  if (!env.CATALOGUE_KV) return { models: [], publishedAt: null };
  const live = await kvJson(env, 'live:v1', KV_TTL);
  return live && Array.isArray(live.models) ? live : { models: [], publishedAt: null };
}

/* ---- النسخة المنشورة من اللوحة، في التخزين مش في الريبو ------------------
   الديبلوي بيمسح live:v1 بس، فالمفتاح ده بيفضل. جواه فروق اللوحة وحدها:
   صفوف عربيات ضافتها اللوحة، وقوايم قطع عدّلتها، ومفاتيح الأكثر مبيعاً.
   مفيش فيه أي حاجة من الكتالوج الأصلي، عشان ما يبقاش نسخة تانية من الحقيقة.
   القراءة العامة بتدمجه فوق الكتالوج وقت الطلب. */
const PUBLISHED_KEY = 'published:v1';

/* الصفحة الواحدة بتقرا نفس المستند من أربع حتت مختلفة (applyPublished،
   conflictSet، mergedPages، mergedPublished). الـmemo مربوط بالطلب نفسه،
   فالقراية بتحصل مرة واحدة في الطلب وما بيفضلش أي نسخة قديمة بعده. */
async function readPublished(env, memo) {
  if (!env.CATALOGUE_KV) return {};
  if (memo && memo.pub) return memo.pub;
  const doc = await kvJson(env, PUBLISHED_KEY, KV_TTL);
  const out = doc && typeof doc === 'object' ? doc : {};
  if (memo) memo.pub = out;
  return out;
}

/* المنطقة دي من ناحية اللي الموقع بيخدمه فعلاً: اللي اللوحة نشرته لو موجود،
   وإلا الملف اللي في الريبو. قبل كده اللوحة كانت بتقرا الملف بس، فبعد النشر
   كانت بترجع تعرض القيمة القديمة وتقول «مفيش تعديلات»، والمنشور مايتشالش. */
async function publishedArea(env, key) {
  const pub = await readPublished(env);
  const v = pub ? pub[key] : null;
  return v === undefined ? null : v;
}

/* بصمة قيمة أساس: بنخزّن البصمة مش القيمة، عشان نعرف بعد كده هل الريبو اتغيّر
   تحت التعديل ولا لأ. مقارنة البصمة أرخص وأدق من مقارنة كائنات كبيرة. */
function canonJson(v) { try { return JSON.stringify(v === undefined ? null : v); } catch (e) { return 'null'; } }
/* الشرائح والسابقة والتقييمات بتتحفظ مع طابع وقت بيتغيّر مع كل نشر، فمقارنة
   المستند كامل بتقول «مش متسجل» حتى لما المحتوى هو هو. المقارنة هنا على المحتوى
   بس: أسماء الطوابع بتتشال قبل المقارنة. */
const DOC_TIME_KEYS = ['updated', 'updatedAt', 'publishedAt', 'readAt'];
/* ملف الشرائح في الريبو بيتخزن كـ{version, updated, slides}, والمنشور في التخزين
   بيتخزن كقايمة. المقارنة كانت بتقارن كائن بقايمة فتقول «مختلف» دايمًا وتعمل
   تعارض وهمي يمنع تعديل السلايدر من إنه يظهر. */
function shippedDocContent(docKey, shipped) {
  if (docKey === 'slides') return docContent(shipped && shipped.slides);
  return docContent(shipped);
}
function docContent(v) {
  /* الطوابع بتتشال من أي عمق، مش من الجذر بس: شريحة جوه السلايدر ليها
     updatedAt بتاعها، وبيفضل يخلي المستند يبان مختلف وهو هو. */
  const walk = (x) => {
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== 'object') return x;
    const out = {};
    for (const k of Object.keys(x)) {
      if (DOC_TIME_KEYS.indexOf(k) !== -1) continue;
      out[k] = walk(x[k]);
    }
    return out;
  };
  return walk(v === undefined ? null : v);
}
async function baseHash(v) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(canonJson(v)));
  return Array.from(new Uint8Array(buf)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
}

async function writePublished(env, patch, baseMap) {
  if (!env.CATALOGUE_KV) throw new Error('no kv');
  const cur = await readPublished(env);
  const next = Object.assign({}, cur, patch, { version: 1, updatedAt: new Date().toISOString() });
  if (baseMap) next.base = Object.assign({}, cur.base || {}, baseMap);
  await env.CATALOGUE_KV.put(PUBLISHED_KEY, JSON.stringify(next));
  return next;
}

/* تقرير التعديلات: كام تعديل شغّال على الموقع، وكام واحد منهم لسه مش متسجل في
   الريبو، وكام واحد الريبو اتغيّر تحته (تعارض). التعديل المتعارض ما بيتطبقش:
   تغيير الريبو بيكسب، واللوحة بتقوله إن فيه تعارض بدل ما تسيبه يختفي في صمت. */
async function overridesReport(env, request) {
  const pub = await readPublished(env);
  const data = (await assetJson(env, request, '/assets/data/catalogue.json')) || {};
  const byId = {};
  for (const b of data.brands || []) for (const m of b.models || []) byId[m.id] = m;
  const out = { total: 0, unpushed: 0, conflicts: [], entries: [] };
  const check = async (key, id, want, cur) => {
    out.total++;
    const differs = canonJson(want) !== canonJson(cur);
    if (differs) out.unpushed++;
    out.entries.push({ id: id, field: key.split(':')[0], unpushed: differs });
    const base = pub.base && pub.base[key];
    if (base) {
      const now = await baseHash(cur);
      if (now !== base) out.conflicts.push({ id: id, field: key.split(':')[0], base: base.slice(0, 8), now: now.slice(0, 8) });
    }
  };
  for (const id of Object.keys(pub.pieces || {})) await check('pieces:' + id, id, pub.pieces[id], byId[id] && byId[id].pieces);
  for (const id of Object.keys(pub.photos || {})) await check('photos:' + id, id, pub.photos[id], byId[id] && byId[id].interior);
  if (pub.featured && Array.isArray(pub.featured.keys)) {
    const curF = { keys: data.featured, electric: (data.electric || {}).models, title: data.featuredTitle };
    await check('featured', 'featured', pub.featured, curF);
    /* النشرة بتكوميت نفس القيم في الريبو، فالبصمة القديمة بتبقى غلط من غير خلاف
       حقيقي. لو المحتوى هو هو، مفيش تعارض. */
    if (canonJson(pub.featured) === canonJson(curF)) {
      out.conflicts = out.conflicts.filter(function (c) { return c.id !== 'featured'; });
      for (const e of out.entries) if (e.id === 'featured') e.unpushed = false;
      out.unpushed = out.entries.filter(function (e) { return e.unpushed; }).length;
    }
  }
  /* الشرائح والسابقة والتقييمات كمان: تعديل السلايدر بيفضل شغّال على الموقع من
     غير ما يتحسب في السطر، وده بيخلي السطر يقول صفر وفيه تعديل لايف. */
  for (const docKey of ['slides', 'gallery', 'reviews']) {
    if (pub[docKey] === undefined) continue;
    const shipped = await assetJson(env, request, '/assets/data/' + docKey + '.json');
    const want = docContent(pub[docKey]), cur = shippedDocContent(docKey, shipped);
    await check(docKey, docKey, want, cur);
    /* النشرة نفسها بتكوميت الملف في الريبو، فالملف بيتغير بعد النشرة، والبصمة
       القديمة بتبقى غلط من غير أي خلاف حقيقي. لو المحتوى نفسه، مفيش تعارض:
       مفيش حاجة بتتخطى، لأن تطبيقه مش هيغيّر حرف. */
    if (canonJson(want) === canonJson(cur)) {
      out.conflicts = out.conflicts.filter(function (c) { return c.id !== docKey; });
      for (const e of out.entries) if (e.id === docKey) e.unpushed = false;
      out.unpushed = out.entries.filter(function (e) { return e.unpushed; }).length;
    }
  }
  return out;
}
async function conflictSet(env, data, request, memo) {
  const pub = await readPublished(env, memo);
  if (!pub.base) return null;
  const byId = {};
  for (const b of data.brands || []) for (const m of b.models || []) byId[m.id] = m;
  const bad = {};
  const test = async (key, cur, want) => {
    const base = pub.base[key];
    if (!base) return;
    /* الريبو فيه نفس القيمة اللي اللوحة نشرتها؟ يبقى مفيش خلاف، والبصمة القديمة
       كانت من قبل الكوميت بتاع النشرة نفسه. */
    if (want !== undefined && canonJson(want) === canonJson(cur)) return;
    if ((await baseHash(cur)) !== base) bad[key] = 1;
  };
  for (const id of Object.keys(pub.pieces || {})) await test('pieces:' + id, byId[id] && byId[id].pieces, pub.pieces[id]);
  for (const id of Object.keys(pub.photos || {})) await test('photos:' + id, byId[id] && byId[id].interior);
  if (pub.featured && Array.isArray(pub.featured.keys)) await test('featured', { keys: data.featured, electric: (data.electric || {}).models, title: data.featuredTitle });
  for (const docKey of ['slides', 'gallery', 'reviews']) {
    if (pub[docKey] === undefined) continue;
    const shipped = request ? await assetJson(env, request, '/assets/data/' + docKey + '.json') : null;
    /* لو المنشور هو نفسه اللي في الريبو، البصمة القديمة مش تعارض: مفيش حاجة
       بتتخطى، وتطبيق المنشور مش بيغيّر حاجة. من غير السطر ده، كل نشرة من اللوحة
       بتعمل تعارض وهمي مع نفسها ويفضل ظاهر له للأبد. */
    if (canonJson(docContent(pub[docKey])) === canonJson(shippedDocContent(docKey, shipped))) continue;
    await test(docKey, shippedDocContent(docKey, shipped));
  }
  return bad;
}
async function readDraft(env) {
  if (!env.CATALOGUE_KV) return { models: [], updatedAt: null };
  /* القراية من التخزين بترجع خطأ لما الحصة اليومية تتقفل. قبل كده كان الخطأ
     بيوصل لطلبات اللوحة كلها فتقفل بـ500 — يعني «مفيش حاجة شغالة». دلوقتي
     بنرجع مسودة فاضية، واللي بيحتاج يعرف إن التخزين مقفول بيشوفها في الرد. */
  try {
    const draft = await env.CATALOGUE_KV.get('draft:v1', 'json');
    return draft && Array.isArray(draft.models) ? draft : { models: [], updatedAt: null };
  } catch (e) {
    STORAGE_DOWN = true;
    KV_ERR = String((e && e.message) || e).slice(0, 180);
    return { models: [], updatedAt: null, unavailable: true };
  }
}

/* الملف اللي بيتبعت للزوار ما بيسَمّيش مصدر الرسمة: بنشيل حقول المصدر من النسخة
   اللي بتتقرا، والنسخة اللي في الريبو بتفضل زي ما هي للسجل. نفس اللي بيعمله
   كضمان إن اللي بيتقدّم نضيف. */
function stripSourceFields(cat) {
  if (!cat) return cat;
  const blocks = [cat.source, cat._meta && cat._meta.source].filter(Boolean);
  for (const src of blocks) for (const k of ['generated_from', 'join_key']) if (k in src) delete src[k];
  for (const b of cat.brands || []) for (const m of b.models || []) {
    if ('sheet' in m) delete m.sheet;
    for (const r of m.kitRows || []) if ('sheet' in r) delete r.sheet;
  }
  /* The retired rows keep their whole record so the redirect has something to
     read, and that record carries a sheet URL. They are served in
     the same JSON, so they have to be stripped with the rest. */
  for (const u of cat.unpublished || []) {
    if ('sheet' in u) delete u.sheet;
    for (const r of u.kitRows || []) if ('sheet' in r) delete r.sheet;
  }
  return cat;
}

/* دمج فروق اللوحة فوق الكتالوج: قوايم القطع والمفاتيح. الصفوف بتتدمج فوق
   قبل كده في نفس الدالة. المفتاح اللي مش موجود في الكتالوج بيتشال، عشان
   إشارة لعربية اتشالت ما تفضلش معلقة. */
async function applyPublished(env, data, request, memo) {
  let pub = await readPublished(env, memo);
  if (!pub || (!pub.pieces && !pub.featured && !pub.brands)) return data;
  /* لو التخزين مش شايل ماركات (مساحة KV جديدة، أو أول نشر لسه ما حصلش)،
     بنرجع لملف الأسماء اللي النشر بيكوميته. الاسم اللي اتنشر من اللوحة
     ما يضيعش عشان مساحة تخزين اتمسحت. */
  if (!pub.brands) {
    try {
      const namesDoc = await assetJson(env, request, '/assets/data/brand-names.json');
      if (namesDoc && Array.isArray(namesDoc.order) && namesDoc.order.length) {
        pub = Object.assign({}, pub, { brands: { names: namesDoc.names || {}, order: namesDoc.order } });
      }
    } catch (e) {}
  }
  const byId = {};
  for (const b of data.brands || []) for (const m of b.models || []) byId[m.id] = m;
  /* الريبو لو اتغيّر تحت تعديل من اللوحة، التعديل ما بيتطبقش: التغيير الجديد
     بيكسب، واللوحة بتعرض التعارض. من غير ده كان تعديل قديم بيمسح شغل جديد. */
  const bad = (await conflictSet(env, data, request, memo)) || {};
  if (pub.pieces) {
    for (const id of Object.keys(pub.pieces)) {
      const m = byId[id];
      if (!m || !Array.isArray(pub.pieces[id]) || bad['pieces:' + id]) continue;
      m.pieces = pub.pieces[id].map(function (p) { return Object.assign({}, p); });
      if (pub.piecesWhen && pub.piecesWhen[id]) m.piecesEditedAt = pub.piecesWhen[id];
    }
  }
  if (pub.photos && typeof pub.photos === 'object') {
    /* صورة الصالون: اللوحة بتحفظ الصورة في التخزين، والسطر هنا هو اللي بيوصلها
       للموقع من غير ما نستنى ديبلوي. القيمة null معناها إن الصورة اتشالت.
       القيمة إما نص (الشكل القديم) أو {file, crop} (الشكل الجديد اللي بيسمح
       بقص مختلف للموبايل والديسكتوب). الشكلين مقبولين، والقديم بيفضل شغّال. */
    for (const id of Object.keys(pub.photos)) {
      const m = byId[id];
      if (!m || bad['photos:' + id]) continue;
      const val = pub.photos[id];
      let file = null;
      let crop = null;
      if (val && typeof val === 'object') {
        file = val.file ? String(val.file) : null;
        crop = val.crop && typeof val.crop === 'object' ? val.crop : null;
      } else if (val) {
        file = String(val);
      }
      if (file) m.interior = file; else delete m.interior;
      if (crop) m.interiorCrop = crop; else delete m.interiorCrop;
    }
  }
  if (pub.featured && Array.isArray(pub.featured.keys) && !bad['featured']) {
    const known = function (k) { const parts = String(k).split('/'); const m = byId[parts[1]]; return !!m; };
    data.featured = pub.featured.keys.filter(known);
    if (pub.featured.title && pub.featured.title.ar) data.featuredTitle = { ar: pub.featured.title.ar, en: pub.featured.title.en || pub.featured.title.ar };
    if (Array.isArray(pub.featured.electric)) {
      data.electric = Object.assign({}, data.electric || {}, { models: pub.featured.electric.filter(known), count: pub.featured.electric.filter(known).length });
    }
  }
  /* أسماء الماركات وترتيبها: التعديل بيتطبق على الكتالوج نفسه، فالرئيسية
     وصفحة الماركات وصفحات الماركة والموديلات كلهم بيقروا النسخة المعدّلة. */
  if (pub.brands) applyBrands(data, pub.brands);
  data.adminOverlay = { count: (pub.models || []).length, publishedAt: pub.updatedAt || null };
  return data;
}

/* عدّاد النشر: كان الداشبورد بيوري عدد الصفوف اللي اللوحة نشرتها، ومكتوب
   عليه «نشر» - يعني رقم بيعدّ نوع واحد من النشر ويسيب الباقي بره. العدّاد ده
   بيزوّد مع كل عملية نشر مهما كان نوعها، وبيحتفظ بآخر واحدة عشان اللوحة تقول
   اتنشر إيه وآخر مرة إمتى. */
/* ---------- البانرات ----------
   بانر = صورة + لينك + مكان + نطاق + مفتاح تشغيل. مفيش استهداف ولا جدولة ولا
   دوران: ده اللي طلبه، وأي زيادة عليه بتخلي الشاشة أصعب من الفايدة.

   المكان لازم يبقى مكان حقيقي في التخطيط: البانر بيتحط في الـHTML على السيرفر،
   ولو مفيش بانر شغّال للمكان ده الصفحة بتطلع زي ما هي بالحرف - مفيش عنصر فاضي
   ولا مسافة، فالصفحة ما بتتحركش لما البانر يتشال.

   لو أكتر من بانر شغّال في نفس المكان على نفس الصفحة، اللي بيظهر هو آخر واحد
   اتشغّل، والقاعدة دي مكتوبة في اللوحة نفسها. */
const BANNER_POSITIONS = [
  { id: 'under-hero', ar: 'الرئيسية: تحت الهيرو' },
  { id: 'above-footer', ar: 'فوق الفوتر — في كل الصفحات' }
];
const BANNER_PAGES = [
  ['/', 'الرئيسية'], ['/brands', 'الماركات'], ['/models', 'كل الموديلات'],
  ['/electric', 'العربيات الكهربائية'], ['/material', 'الفيلم'], ['/work', 'شغلنا'],
  ['/about', 'من نحن'], ['/warranty', 'الضمان'], ['/search', 'البحث'], ['/garage', 'الجراج'],
  ['/brands/*', 'كل صفحات الموديلات'], ['/years/*', 'صفحات السنين'],
  ['/guides/interior-protection', 'دليل: الكيت بيحمي إيه'], ['/guides/screens', 'دليل: الشاشات'],
  ['/guides/gauges-console', 'دليل: العدادات والكونسول'], ['/guides/tpu-film', 'دليل: فيلم TPU'],
  ['/guides/which-kit-fits', 'دليل: كيت عربيتك'], ['/privacy', 'سياسة الخصوصية'], ['/terms', 'الشروط والأحكام']
];
let BANNER_DOC = null;
let BA_DOC = null;
let CHROME_DOC = null;
  /* ---------- فحص الضمان للعميل ----------
     العميل بيكتب رقم لوحته أو تليفونه، وبيشوف سجله هو بس. الشروط:
     - مطابقة تامة: بعد تطبيع الأرقام والمسافات، مفيش أي «قريب من».
     - مفيش أي فرق في الرد بين «مفيش» و«فيه بس مش بتاعك»: الرد واحد.
     - مفيش قايمة ومفيش تصدير ومفيش عدّاد بيبان.
     - كل محاولة بتتحسب على الآي بي، ولو زادت بيتقفل، عشان الصفحة ما تبقاش
       أداة تخمين. */
/* شهادة نموذجية بنفس شكل شهادة العميل: بيانات مكتوبة باين إنها نموذج، عشان
   أي حد يفتح /warranty?sample=1 يشوف الشكل من غير ما يمسك سجل عميل. */
const SAMPLE_REC = {
  num: '341312',
  name: 'اسم العميل',
  phone: '01000000000',
  model: 'موديل العربية',
  year: '2024',
  vin: '',
  plate: 'أ ب ج ١٢٣٤',
  kit: 'كيت كامل',
  pieces: 'الشاشة، العدادات، الكونسول',
  installer: 'فريق إن شيلد',
  at: '2026-12-01'
};

async function warrantyCheckApi(request, env) {
    const ip = clientIp(request);
    const rk = 'wcheck:' + ip;
    if (await sharedFailCount(env, rk) >= 12) {
      return jsonResp({ ok: false, error: 'محاولات كتير. استنى ربع ساعة وجرّب تاني.' }, 429);
    }
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'مفيش بيانات' }, 400); }
    const raw = String((body && body.q) || '').trim();
    if (raw.length < 4) return jsonResp({ ok: true, found: false });
    const norm = function (v) { return String(v == null ? '' : v).replace(/[\s\-_.]/g, '').replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }); };
    const q = norm(raw);
    const digits = q.replace(/\D/g, '');
    /* قراءة صارمة: لو التخزين نفسه وقع، العميل لازم يشوف «الخدمة مش متاحة»،
       مش «مفيش سجل» — الاتنين كانوا بيطلعوا نفس الرسالة قبل كده. */
    let items = [];
    try {
      const rawDoc = await env.CATALOGUE_KV.get(WARRANTY_KEY);
      const doc = rawDoc ? JSON.parse(rawDoc) : null;
      items = doc && Array.isArray(doc.items) ? doc.items : [];
    } catch (e) {
      return jsonResp({ ok: false, storeDown: true, error: wantsEn(request)
        ? 'The warranty service is not available right now. Try again in a little while, or message us on WhatsApp.'
        : 'خدمة الضمان مش متاحة دلوقتي. جرّب بعد شوية، أو كلّمنا على واتساب.' }, 503);
    }
    /* السجل التجريبي مبيطلعش لعميل: علامة demo على السجل، وكمان اسم الاختبار. */
    items = items.filter(function (r) {
      if (!r) return false;
      if (r.demo === true) return false;
      if (String(r.name || '').trim() === 'تجربة ديمو') return false;
      return true;
    });
    let rec = null;
    for (let i = 0; i < items.length; i++) {
      const r = items[i];
      const plate = norm(r.plate), phone = norm(r.phone);
      if (!q) continue;
      const num = String(warrantyNum(r));
      if ((plate && plate === q) || (phone && (phone === q || (digits && phone === digits))) || (digits.length === 6 && digits === num)) { rec = r; break; }
    }
    if (!rec) {
      await noteSharedFail(env, rk);
      return jsonResp({ ok: true, found: false });
    }
    const at = rec.at ? new Date(rec.at) : null;
    let end = null;
    if (at) { end = new Date(at.getTime()); end.setFullYear(end.getFullYear() + 5); }
    /* لينك الشهادة بيتولّد هنا: العميل بيدوس عليه وينزل الملف على طول، من غير
       أي حاجة تتنفّذ في صفحته. التوقيع هو اللي بيمنع حد يخمّن سجل حد تاني. */
    const certUrl = '/api/cert.pdf?id=' + encodeURIComponent(String(rec.id || '')) + '&t=' + (await certToken(env, String(rec.id || '')));
    /* نفس حساب الشهادة بالحرف: التقويم مش المللي ثانية، والعداد اللي بيتعرض
       في الاستعلام هو نفسه اللي في الشهادة - رقم واحد في المكانين. */
    const win = warrantyWindow(rec.at ? String(rec.at).slice(0, 10) : '', cairoToday());
    const v = function (x) { return String(x == null ? '' : x).trim(); };
    const num = String(warrantyNum(rec) || '');
    /* الشهادة نفسها، بنفس تصميم الـPDF، بتتبني هنا وبتتبعت جاهزة للصفحة. */
    const view = certViewHtml(Object.assign({}, rec, { num: num }), win, num);
    return jsonResp({
      ok: true, found: true,
      cert: certUrl,
      view: view,
      rec: {
        num: String(warrantyNum(rec) || ''),
        name: v(rec.name), phone: v(rec.phone), model: v(rec.model), plate: v(rec.plate),
        year: v(rec.year), vin: v(rec.vin), kit: v(rec.kit),
        pieces: v(rec.pieces), installer: v(rec.installer),
        at: at ? at.toISOString() : null,
        end: end ? end.toISOString() : null
      },
      left: win ? {
        label: win.label, endLabel: win.endLabel, startLabel: win.startLabel,
        pctLeft: win.pctLeft, expired: win.expired, months: win.totalMonths
      } : null
    });
  }

/* ---------- مسودة الجزء ----------
   كل جزء من أجزاء الموقع ليه مسودة منفصلة عن المنشور. الحفظ بيكتب في
   «<الجزء>:draft»، والموقع بيفضل على المنشور، والمعاينة بتلفّ التخزين
   (worker/preview.js) عشان صاحب الموقع يشوف المسودة من غير ما الزوار يشوفوها،
   والنشر بينقل المسودة على المنشور ويمسحها. */
function partLiveKey(part) { return part + ':v1'; }
function partDraftKey(part) { return part + ':draft'; }
async function partDraftDoc(env, part, liveDoc) {
  const d = await kvJson(env, partDraftKey(part));
  if (d && Array.isArray(d.items)) return d;
  return liveDoc || { version: 1, items: [] };
}
async function partDraftSave(env, part, doc) {
  doc.version = 1;
  doc.updatedAt = new Date().toISOString();
  await env.CATALOGUE_KV.put(partDraftKey(part), JSON.stringify(doc));
  /* مسودة: مش بتلمس الصفحات المنشورة، فما بتبطّلش المولّد. */
  return doc;
}
async function partPublishDoc(env, part, doc) {
  await env.CATALOGUE_KV.put(partLiveKey(part), JSON.stringify(doc));
  await env.CATALOGUE_KV.delete(partDraftKey(part));
  /* النشر من البانل بيزوّد رقم إصدار الموقع بنفس الطريقة اللي الناشر بيستخدمها.
     من غير كده كاش الحافة بيفضل بالنسخة القديمة لحد ما وقته يخلص، وصاحب الموقع
     يحفظ ويشوف القديم فيفتكر إن الحفظ مش شغال. وبنفضّي كاش الذاكرة في نفس النسخة. */
  kvMemBust();
  await bumpContentRev(env);
  try { await bumpSiteRev(env); } catch (e) {}
  try { await bumpContentRev(env); } catch (e) {}
  return doc;
}

async function readScreensOver(env) {
  try { return screensClean(await kvJson(env, 'screens:v1')); }
  catch (e) { return screensClean(null); }
}
async function readBeforeAfter(env) {
  try { const d = await kvJson(env, 'beforeafter:v1'); return d && Array.isArray(d.items) ? d : { version: 1, items: [] }; }
  catch (e) { return { version: 1, items: [] }; }
}
async function readBanners(env) {
  try { const d = await kvJson(env, 'banners:v1'); return d && Array.isArray(d.items) ? d : { version: 1, allOff: false, items: [] }; }
  catch (e) { return { version: 1, allOff: false, items: [] }; }
}
function bannerApplies(b, path) {
  if (!b || !b.on) return false;
  const sc = b.scope || { type: 'all' };
  if (sc.type === 'all') return true;
  if (sc.type === 'one') {
    const want = String(sc.page || '');
    if (want.slice(-2) === '/*') return path.indexOf(want.slice(0, -1)) === 0;
    return path === want;
  }
  if (sc.type === 'some') return (sc.pages || []).indexOf(path) > -1;
  return false;
}
function bannerFor(doc, pos, path) {
  if (!doc || doc.allOff) return null;
  const hits = (doc.items || []).filter(function (b) { return b.pos === pos && bannerApplies(b, path); });
  if (!hits.length) return null;
  hits.sort(function (a, b) { return String(b.onAt || b.at || '').localeCompare(String(a.onAt || a.at || '')); });
  return hits[0];
}
function bannerHtml(b) {
  if (!b || !b.file) return '';
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const x = b.crop && typeof b.crop.x === 'number' ? b.crop.x : 50;
  const y = b.crop && typeof b.crop.y === 'number' ? b.crop.y : 50;
  const isVid = /\.(mp4|webm)$/i.test(String(b.file));
  /* بانر فيديو: بيشتغل لوحده، من غير صوت، وبيلف. poster لو اتحط بيبان قبل ما يبدأ،
     ولو المتصفح رفض التشغيل التلقائي بيفضل الـposter ظاهر - مفيش مربع أسود. */
  const img = isVid
    ? '<video src="/assets/img/banners/' + e(b.file) + '"' + (b.poster ? ' poster="/assets/img/banners/' + e(b.poster) + '"' : '') +
      ' autoplay muted loop playsinline preload="metadata" aria-label="' + e(b.altAr || b.title || '') + '"' +
      ' style="width:100%;height:100%;object-fit:cover;object-position:' + x + '% ' + y + '%;display:block"></video>'
    : '<img src="/assets/img/banners/' + e(b.file) + '" alt="' + e(b.altAr || b.title || '') + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;object-position:' + x + '% ' + y + '%;display:block">';
  const inner = b.link
    ? '<a href="' + e(b.link) + '" style="display:block;text-decoration:none">' + img + '</a>'
    : img;
  return '<div class="inshield-banner" data-pos="' + e(b.pos) + '" style="margin:18px auto;max-width:1100px;padding:0 16px">' +
    '<div style="border-radius:14px;overflow:hidden;background:#0d1a15">' + inner + '</div></div>';
}
/* الحقن: قبل الفوتر، وبعد الهيرو في الرئيسية. مش بنضيف أي عنصر لو مفيش بانر. */
function injectBanners(html, path) {
  const doc = BANNER_DOC;
  if (!doc || doc.allOff) return html;
  const foot = bannerFor(doc, 'above-footer', path);
  if (foot) {
    const tag = bannerHtml(foot);
    if (tag && html.indexOf('<footer') > -1) html = html.replace('<footer', tag + '<footer');
  }
  if (path === '/') {
    const hero = bannerFor(doc, 'under-hero', path);
    if (hero) {
      const tag = bannerHtml(hero);
      const at = html.indexOf('<section class="hero"');
      if (tag && at > -1) {
        const end = html.indexOf('</section>', at);
        if (end > -1) html = html.slice(0, end + 10) + tag + html.slice(end + 10);
      }
    }
  }
  return html;
}

/* ---------- الأقسام ----------
   القسم بقى سجل في التخزين، مش سطر في لستة مكتوبة في الكود. السجل: عنوان
   عربي وإنجليزي، slug، ترتيب، مفتاح تشغيل، ونص/صور/زرار واتساب. القسم بيطلع
   في القائمة اللي فوق وفي القايمة اللي في المنيو، وبيفتح على صفحة بالشكل
   بتاع الموقع نفسه - نفس الهيدر والفوتر والخطوط، مش قالب تاني.

   قاعدتين صارمتين: القسم المخفي أو اللي مفيش فيه أي محتوى مش بيظهر في القائمة
   وصفحته بترجع 404، ومفيش قسم بيطلع صفحة فاضية في المنيو. */
let SECTION_DOC = null;
let SEO_DOC = emptySeo();
let MAINT = { on: false, msg: '' };
let TRACK_HOSTS = [];
/* سلاجات ماركات مكتوبة غلط وانتشرت برّه الموقع (لينك قديم على فيسبوك مثلاً).
   المفتاح هو الغلط والقيمة هي الصح: /brands/avartr/... بقى /brands/avatr/...
   بـ301، عشان اللينك القديم ما يفضلش 404. الحتة دي بتتحوّل لصفحة الموديل
   الصح في خطوة واحدة، لأن المسار الصح هو نفسه المسار القانوني. */
const BRAND_ALIASES = { avartr: 'avatr' };
/* صفحات السيو: الكائن جاي من worker/seo-pages.js (مولّد من ملف البيانات)،
   فمفيش أي قراءة ملفات وقت الطلب ولا وقت البناء. */
const SEO_PATHS = SEO_PAGES;

const RESERVED_PATHS = ['brands', 'models', 'electric', 'material', 'work', 'search', 'credits', 'admin', 'api', 'assets', 'years', 'about', 'privacy', 'terms', 'guides', 'parts', 'fonts', 'theme', 'warranty', 'garage', 'favicon.ico', 'robots.txt', 'sitemap.xml'];
let SECTIONS_FROM_MEMO = false;
async function readSections(env) {
  try {
    const before = KV_MEM_HITS;
    const d = await kvJson(env, 'sections:v1');
    SECTIONS_FROM_MEMO = KV_MEM_HITS > before;
    return d && Array.isArray(d.items) ? d : { version: 1, items: [] };
  }
  catch (e) { SECTIONS_FROM_MEMO = false; return { version: 1, items: [] }; }
}
/* قراية طازة بتتخطى كاش الذاكرة وكاش الحافة. بتتنادي مرة واحدة بس، ولما
   الصفحة المطلوبة تبقى مش موجودة في النسخة المخزنة: بعد النشر، الـisolate
   التاني بيفضل شايف النسخة القديمة لحد ٦٠ ثانية، فصفحة قسم منشور حديثاً
   كانت بترجع «مش موجود» لمدة دقيقة. */
async function readSectionsFresh(env) {
  try {
    const d = await kvGet(env, 'sections:v1', 'json', 0);
    SECTIONS_FROM_MEMO = false;
    return d && Array.isArray(d.items) ? d : { version: 1, items: [] };
  } catch (e) { SECTIONS_FROM_MEMO = false; return { version: 1, items: [] }; }
}
function sectionBySlug(doc, slug) {
  const want = String(slug || '').toLowerCase();
  return liveSections(doc).filter(function (x) { return String(x.slug).toLowerCase() === want; })[0];
}
function itemOfSection(sec, slug) {
  if (!sec) return null;
  const want = String(slug || '').toLowerCase();
  return (sec.items || []).filter(function (x) { return String(x.slug || x.id).toLowerCase() === want; })[0];
}
function sectionHasContent(s) {
  if (!s) return false;
  const b = s.body || {};
  return !!(String(b.textAr || '').trim() || String(b.textEn || '').trim() || (b.images || []).length || (s.items || []).length);
}
function liveSections(doc) {
  return ((doc && doc.items) || [])
    .filter(function (s) { return s && s.on && s.slug && sectionHasContent(s); })
    .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
}
function sectionNavHtml(doc, en) {
  const live = liveSections(doc);
  if (!live.length) return '';
  return live.map(function (s) {
    const t = en ? (s.titleEn || s.titleAr) : (s.titleAr || s.titleEn);
    return '<a href="/' + s.slug + '">' + String(t || '').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</a>';
  }).join('');
}
/* القائمة بتتحقن في المكان اللي قبل لينكات الصفحة الواحدة (#why و#contact)،
   في النسختين: قائمة الديسكتوب وقائمة الموبايل. */
function injectSectionNav(html, doc, en) {
  const links = sectionNavHtml(doc, en);
  if (!links) return html;
  html = html.replace(/(<nav class="nav"[\s\S]*?)(<a href="#why")/, function (m, a, b) { return a + links + b; });
  html = html.replace(/(<nav class="nav-panel-in"[\s\S]*?)(<a href="#why")/, function (m, a, b) { return a + links + b; });
  return html;
}
/* صفحة فحص الضمان: مربع واحد، زرار واحد، ونتيجة واحدة. مفيش قايمة ومفيش
   عدّاد ومفيش أي حاجة بتقول إن فيه سجل تاني بالاسم اللي اتكتب. */
/* صفحة الجراج: نفس الحكاية، النص بيتكتب باللغة المختارة وقت الطلب. */
function garageBody(en) {
  if (en) {
    return '<article class="guide"><h1>Your garage</h1>' +
      '<p>The cars you saved are kept in this browser, on your own device. No account, no upload, and if you clear your browser data the garage empties.</p>' +
      '<div id="garageList" style="margin-top:16px"></div></article>';
  }
  return '<article class="guide"><h1>الجراج</h1>' +
    '<p>العربيات اللي حفظتها، محفوظة في المتصفح بتاعك انت. مفيش حساب ومفيش رفع، ولو مسحت بيانات المتصفح الجراج بيفضى.</p>' +
    '<div id="garageList" style="margin-top:16px"></div></article>';
}

/* قسم الشاشات والعدادات: صفحة سيرفر بتتبني من assets/data/screen-cards.json،
   وكارت لكل موديل بيفتح صفحة الكيت بتاعته. نفس قشرة الموقع زي الجراج والضمان. */
const SCREENS_CSS = `
.screens-page .screens-brand{margin:26px 0 10px;font-size:1.05rem}
.screens-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
.screens-grid>.scr-page{display:contents}
.screens-grid>.scr-hint,.screens-grid>.muted{grid-column:1/-1}
.screens-grid>.scr-more{grid-column:1/-1;justify-self:center;margin:10px 0 4px}
@media(min-width:1024px){.screens-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}}
@media(min-width:1280px){.screens-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}}
@media(min-width:760px){.screens-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.scr-hint{grid-column:1/-1;margin:0 0 4px;font-size:13.5px;color:#5d6b64}
.scr-search{position:relative}
.screens-page .scr-search{max-width:none}
.screens-page .scr-search input{border:1px solid var(--line-2);border-radius:14px;background:var(--panel,#fff);padding-block:14px;padding-inline:52px;font:inherit;font-size:var(--t3);color:var(--text)}
.screens-page .scr-search input:focus{outline:none;border-color:rgba(var(--sf-rgb-green-01,49,212,101),.55);box-shadow:0 0 0 4px rgba(var(--sf-rgb-green-01,49,212,101),.12)}
.screens-page .scr-search .hs-ico{inset-inline-start:auto;inset-inline-end:17px;width:19px;height:19px;fill:var(--muted)}
.screens-page .scr-qres{margin:6px -12px 0;padding:8px 12px 4px;max-height:420px;overflow:auto}
.scr-qres[hidden]{display:none}
.screens-page .sr-item{background:#fff}
.screens-page .scr-order{margin:18px 0 8px;background:rgba(6,14,9,.78);border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:16px}
.screens-page .scr-order h2{margin:0 0 4px;font-size:1.05rem;color:#f2f7f4}
.screens-page .scr-order p{margin:0 0 12px;color:#cfdcd4;font-size:13px}
.screens-page .scr-modes{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.screens-page .scr-mode{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);border-radius:999px;padding:10px 18px;font:inherit;font-size:14px;color:#f2f7f4;cursor:pointer}
.screens-page .scr-mode.is-on{background:#31d465;border-color:#31d465;color:#06140a;font-weight:700}
.scr-book{display:inline-block;background:transparent !important;color:#8CC63E !important;font-weight:700 !important;border:1.5px solid #8CC63E !important;border-radius:12px;padding:12px 22px;text-decoration:none !important;font-size:15px;margin:10px 0 0 10px}
.scr-book:hover,.scr-book:focus-visible{background:rgba(140,198,62,.16) !important;color:#a6dc5c !important}
.scr-book-row{margin:14px 0 0}
.scr-book-row .scr-book{margin:0}
@media(max-width:520px){.scr-order .scr-book{display:block;width:100%;text-align:center;margin:10px 0 0}}
.screens-page .scr-order a.scr-go,.screens-page a.scr-go{display:inline-block;background:#31d465 !important;color:#06140a !important;font-weight:700 !important;border-radius:12px;padding:13px 22px;text-decoration:none !important;font-size:15px;border:0}
/* قاعدة الموقع العامة بتلوّن أي لينك جوه .guide بالأخضر الفاتح بـ!important
   وبمحدد فيه id، فده المحدد اللي بيكسبها عشان الزرار يبقى مقروء. */
body.has-pagebg #view-app.guide-page .guide .scr-order a.scr-go{background:#31d465 !important;color:#06140a !important}
.screens-page .scr-order a.scr-go:hover,.screens-page .scr-order a.scr-go:focus-visible,.screens-page a.scr-go:hover{background:#3fe073 !important;color:#06140a !important}

.scr-sub .scr-chips{scrollbar-width:none;-ms-overflow-style:none}
.scr-sub .scr-chips::-webkit-scrollbar{display:none}
@media(min-width:900px){.screens-page{max-width:1180px;margin-inline:auto}.screens-page .scr-pick{max-width:none}}
@media(min-width:760px){.screens-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}}
.scr-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.scr-chip{padding:8px 14px;border:1px solid #dbe7df;border-radius:999px;background:#fff;font:inherit;font-size:13.5px;cursor:pointer;color:inherit}
.scr-chip.on{background:#e8f7ee;border-color:#2f9e5f;color:#0b6b31;font-weight:700}
.scr-sub{margin-top:10px}
.scr-sub[hidden]{display:none}
.scr-sub-lab{display:block;font-size:12.5px;color:#5d6b64;margin-bottom:6px}
.scr-sub .scr-chips{margin-top:0;flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}
.scr-sub .scr-chip{white-space:nowrap}
.scr-img{position:relative;display:block;border-radius:10px;overflow:hidden;background:#0b0b0b;aspect-ratio:16/10}
.scr-img .sc-photo{width:100%;height:100%;object-fit:cover;display:block}
.scr-img .sc-nophoto{display:grid;place-items:center;height:100%;color:#8fa39a;font-size:12px}
.scr-img .sc-diag{position:absolute;inset-inline-end:6px;bottom:6px;width:38%;border-radius:6px;border:1px solid rgba(255,255,255,.18);background:#0b0b0b}
.scr-badge{position:absolute;inset-inline-start:6px;top:6px;background:rgba(6,33,15,.78);color:#8ef0b0;font-size:11px;padding:3px 8px;border-radius:999px}
.screens-card{display:flex;flex-direction:column;gap:6px;border:1px solid #dbe7df;border-radius:14px;padding:8px;text-decoration:none;background:#fff;color:inherit}
.screens-card img{width:100%;height:auto;border-radius:10px;display:block;background:#0b0b0b}
.screens-name{font-weight:600;font-size:.95rem;color:#0f1b14 !important}
.screens-years{font-size:.8rem;opacity:1;color:#40514a !important}
/* كارت الجريد أبيض، وقاعدة الموقع بتلوّن أي لينك جوه .guide بالأخضر الفاتح
   (1.56:1 على أبيض). النص هنا بقى غامق عشان يتقري. */
.screens-page .screens-card .screens-name,.screens-page .screens-card .screens-years{color:#0f1b14 !important}
.screens-interior{width:100%;height:auto;border-radius:10px;display:block;margin-top:4px;object-fit:cover}
.screens-back{display:inline-block;margin-bottom:8px;font-size:.9rem}
.screens-item .screens-hero{margin:18px 0;max-width:620px}
.screens-item .screens-hero img{width:100%;height:auto;border-radius:14px;display:block;background:#0b0b0b}
.screens-specs{display:grid;grid-template-columns:1fr;gap:10px;margin:18px 0}
@media(min-width:700px){.screens-specs{grid-template-columns:repeat(2,minmax(0,1fr))}}
.screens-specs div{border:1px solid #dbe7df;border-radius:12px;padding:10px 12px}
.screens-specs dt{font-size:.8rem;opacity:.65;margin:0 0 4px}
.screens-specs dd{margin:0;font-weight:600;font-size:.95rem}
.screens-cta{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}
.screens-pick{margin:18px 0}
.screens-pick h2{font-size:1rem;margin:0 0 8px}
.screens-parts{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:700px){.screens-parts{grid-template-columns:repeat(2,minmax(0,1fr))}}
.screens-parts li{border:1px solid #dbe7df;border-radius:12px;padding:10px 12px}
.screens-parts label{display:flex;align-items:center;gap:8px;cursor:pointer}
.scr-pick{max-width:760px;margin:22px auto 8px;background:#fff;border:1px solid #dbe7df;border-radius:18px;padding:18px}
.scr-pick-in{display:grid;grid-template-columns:1fr;gap:14px}
.scr-f{display:flex;flex-direction:column;gap:6px}
@media(min-width:700px){.scr-pick-in{grid-template-columns:repeat(3,minmax(0,1fr));align-items:end}.scr-go{grid-column:1/-1}}
.scr-lab{font-size:13px;font-weight:700;color:#4b5b52}
.scr-sel{width:100%;font:inherit;padding:10px 12px;border:1px solid #dbe7df;border-radius:12px;background:#fff}
.scr-sel:disabled{opacity:.55}
.scr-go{width:100%;padding:12px;border-radius:12px;border:0;background:#0b7a3b;color:#fff;font:inherit;font-weight:700;cursor:pointer}
.scr-go:disabled{opacity:.5;cursor:default}
.screens-tools{margin:18px 0 8px}
.screens-search{display:flex;flex-direction:column;gap:6px;border:1px solid #dbe7df;border-radius:18px;padding:10px 14px;background:#fff;max-width:760px}
.screens-search input{width:100%;border:0;outline:0;padding:6px 2px;font:inherit;background:transparent}
.screens-az{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:center;gap:1px;overflow:hidden;width:100%;scrollbar-width:none}
.screens-az::-webkit-scrollbar{display:none}
.screens-az .az{border:0;background:transparent;color:#4b5b52;border-radius:6px;min-width:0;padding:2px 0;font:inherit;font-size:.68rem;cursor:pointer;line-height:1;text-align:center}
.screens-az .az.on{background:#0b7a3b;color:#fff}

.scr-row{display:grid;grid-template-columns:1fr;gap:12px;align-items:end}
@media(min-width:700px){.scr-row{grid-template-columns:1.15fr 1fr 1fr}}
.scr-pick{position:relative}

/* بطاقة الاختيار في /screens بيضاء، لكن مكوّنات الشريط (sel-*) والأقراص
   وشريط الحروف متستايلة لخلفية غامقة بـ!important، فكانت بتطلع أبيض على
   أبيض. هنا نفس العناصر بألوان خلفية فاتحة وبنفس القوة. */
body.has-pagebg #view-app .scr-pick .sel-row{background:#f4f8f5 !important;border:1px solid #dbe7df !important;backdrop-filter:none !important}
body.has-pagebg #view-app .scr-pick .sel-f{color:#0b120e !important;background:#fff !important;border:1px solid #dbe7df !important}
body.has-pagebg #view-app .scr-pick .sel-lbl,
body.has-pagebg #view-app .scr-pick .sel-f>span{color:#5d6b64 !important}
body.has-pagebg #view-app .scr-pick .sel-inp{color:#0b120e !important;background:#fff !important}
body.has-pagebg #view-app .scr-pick .sel-inp option{color:#0b120e !important;background:#fff !important}
body.has-pagebg #view-app .scr-pick .screens-az .az{color:#0b120e !important;background:transparent !important;border:0 !important;font-weight:600 !important}
body.has-pagebg #view-app .scr-pick .screens-az .az.on{color:#fff !important;background:#0b7a3b !important}
body.has-pagebg #view-app .scr-pick .screens-az .az:disabled{color:#a9b7ae !important}
body.has-pagebg #view-app .scr-pick #scrChips .scr-chip,
body.has-pagebg #view-app .scr-pick .scr-cats .scr-chip{color:#0b120e !important;background:#fff !important;border:1px solid #dbe7df !important}
body.has-pagebg #view-app .scr-pick #scrChips .scr-chip.on,
body.has-pagebg #view-app .scr-pick #scrChips .scr-chip[aria-pressed="true"],
body.has-pagebg #view-app .scr-pick .scr-cats .scr-chip.on,
body.has-pagebg #view-app .scr-pick .scr-cats .scr-chip[aria-pressed="true"]{color:#0b6b31 !important;background:#e8f7ee !important;border-color:#2f9e5f !important}
body.has-pagebg #view-app .scr-pick .scr-hint,
body.has-pagebg #view-app .scr-pick .scr-lab,
body.has-pagebg #view-app .scr-pick #scrQRes .scr-hint,
body.has-pagebg #view-app .scr-pick #scrRes .scr-hint,
body.has-pagebg #view-app .scr-pick #scrQRes .scr-lab{color:#5d6b64 !important}
/* الشريط الثابت تحت كان بيغطي آخر صف في البطاقة */
@media(max-width:979px){.screens-page{padding-bottom:calc(84px + env(safe-area-inset-bottom))}}
.scr-f-brand{position:static}
.scr-brand-btn{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:start;cursor:pointer;min-height:44px}
.scr-brand-btn .scr-caret{opacity:.55;font-size:.8rem}
.scr-brand-btn img{width:22px;height:22px;object-fit:contain;vertical-align:-5px;margin-inline-end:6px}
.scr-pop{position:absolute;z-index:80;inset-inline-start:0;inset-inline-end:auto;width:min(560px,92vw);top:calc(100% + 8px);background:#fff;border:1px solid #dbe7df;border-radius:16px;
  box-shadow:0 18px 40px rgba(11,26,18,.18);padding:12px;display:flex;flex-direction:column;gap:10px;max-height:min(66vh,430px)}
.scr-pop[hidden]{display:none}
.scr-q{width:100%;font:inherit;padding:10px 12px;border:1px solid #dbe7df;border-radius:12px;background:#fff}
.scr-pop>*{flex:0 0 auto}
.scr-pop .screens-az{overflow-x:auto;min-height:26px;height:26px;display:grid}
.scr-pop .screens-az .az{height:24px;display:grid;place-items:center}
.scr-brands{overflow:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:2px}
@media(min-width:560px){.scr-brands{grid-template-columns:repeat(3,minmax(0,1fr))}}
.scr-b{display:flex;align-items:center;gap:8px;border:1px solid #e3ece7;border-radius:12px;padding:8px;background:#fff;cursor:pointer;font:inherit;font-size:.85rem;text-align:start;color:inherit}
.scr-b:hover{border-color:#b9d6c6}
.scr-b.on{border-color:#0b7a3b;box-shadow:0 0 0 2px rgba(11,122,59,.16)}
.scr-b .bl{width:26px;height:26px;flex:0 0 26px;display:grid;place-items:center;border-radius:6px;background:#f4f7f5;overflow:hidden}
.scr-b .bl.is-dark{background:#0b1a12}
.scr-b .bl img{width:22px;height:22px;object-fit:contain;display:block}
.scr-res{margin-top:16px}
.scr-res:empty{display:none}
.screens-az .az.is-off{opacity:.35}
`;

function normAscii(v) {
  return String(v == null ? '' : v).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\u0600-\u06ff ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const SCREENS_JS = String.raw`(function(){
  /* إتمام الطلب في صفحة الشاشة: التلات اختيارات بتتكتب في رسالة الواتساب.
     الصفحة HTML ثابت، فالسكربت ده هو اللي بيحرّك الأزرار ويبني النص. */
  (function(){
    var ob=document.getElementById('scrOrder');
    if(!ob) return;
    var wa=document.getElementById('scrwa');
    if(!wa) return;
    var base='';
    try{ base=decodeURIComponent(((wa.getAttribute('data-base')||'').split('text=')[1])||''); }catch(e){ base=''; }
    var parts=document.getElementById('scrParts');
    function picked(){
      if(!parts) return [];
      var out=[], bs=parts.querySelectorAll('.scr-piece.is-on');
      for(var i=0;i<bs.length;i++) out.push(bs[i].getAttribute('data-label')||bs[i].textContent.trim());
      return out;
    }
    function apply(){
      var on=ob.querySelector('.scr-mode.is-on');
      var lab=on?(on.getAttribute('data-label')||on.textContent.trim()):'';
      var txt=base;
      var pp=picked();
      if(pp.length) txt+='\n\nالقطع: '+pp.join('، ');
      if(lab) txt+='\n'+lab;
      wa.setAttribute('href','https://wa.me/201147020100?text='+encodeURIComponent(txt));
    }
    ob.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('.scr-mode'):null;
      if(!b) return;
      var was=b.classList.contains('is-on');
      var bs=ob.querySelectorAll('.scr-mode');
      for(var i=0;i<bs.length;i++){ bs[i].classList.remove('is-on'); bs[i].setAttribute('aria-pressed','false'); }
      if(!was){ b.classList.add('is-on'); b.setAttribute('aria-pressed','true'); }
      apply();
    });
    if(parts){
      parts.addEventListener('click',function(e){
        var b=e.target.closest?e.target.closest('.scr-piece'):null;
        if(!b) return;
        var on=b.classList.toggle('is-on');
        b.setAttribute('aria-pressed',on?'true':'false');
        apply();
      });
    }
    apply();
  })();
  var raw=document.getElementById('scrData');
  if(!raw) return;
  var D=null;
  try{ D=JSON.parse(raw.textContent); }catch(e){ return; }
  var en=document.documentElement.lang==='en';
  /* نفس تصحيح الـslug اللي السيرفر بيستخدمه (SLUG_FIX في routes.js):
     الجدول بيتبعت جوه السكربت، فمفيش نسخة تانية تتفرّق عنه. */
  var SLUG_FIX=__SCREEN_SLUG_FIX__;
  function screenSlug(b,id){ return SLUG_FIX[String(id||'')]||String(id||''); }
  var Q=document.getElementById('scrQ'), QRes=document.getElementById('scrQRes'),
      Chips=document.getElementById('scrChips'), Mchips=document.getElementById('scrMchips'),
      Ychips=document.getElementById('scrYchips'), Mwrap=document.getElementById('scrMwrap'),
      Ywrap=document.getElementById('scrYwrap'), R=document.getElementById('scrRes');
  if(!Q||!R) return;
  var T={
    all:en?'All models':'كل الموديلات',
    anyY:en?'All years':'كل السنوات',
    none:en?'No screens for that choice yet.':'مفيش شاشة للاختيار ده لسه.',
    noRes:en?'Nothing by that name':'مفيش نتيجة بالاسم ده',
    hint:en?'Every model we cover, screens and gauges. Pick a make above to narrow it.':'كل الموديلات اللي بنغطيها، شاشات وعدادات. اختار ماركة من فوق لو عايز تضيّق.',
    clear:en?'Clear':'مسح',
    scr:en?'Screen':'شاشة',
    gau:en?'Gauges':'عدادات',
    both:en?'Screen + gauges':'شاشة + عدادات',
    pb:en?'Piano Black':'بيانو بلاك',
    ask:en?'Ask us':'اسألنا',
    needPhoto:en?'Needs a photo':'محتاجة صورة',
    models:en?'Models':'الموديلات',
    year:en?'Year':'السنة'
  };
  function esc(x){return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  var brands=[], seen={};
  D.forEach(function(d){ if(!seen[d.b]){ seen[d.b]=1; brands.push({id:d.b,name:d.bn||d.b}); } });
  brands.sort(function(a,b){return String(a.name).localeCompare(String(b.name),'en',{numeric:true,sensitivity:'base'});});
  var POP=['toyota','kia','mg','chery','byd','bmw','mercedes-benz','audi','volkswagen','hyundai','nissan','chevrolet'];
  var st={b:'',m:'',y:'',c:''}, q='';
  function yearsText(d){ return (d.y||[]).map(function(r){return r[0]===r[1]?String(r[0]):r[0]+'-'+r[1];}).join(' · '); }
  function covers(d,yr){ return (d.y||[]).some(function(r){return yr>=r[0]&&yr<=r[1];}); }
  /* صور الكروت بقت WebP (نفس المقاس 400x267 وأخف 90%) وبترجع JPG لو النص مش موجود. */
  function webpOf(u){
    var s=String(u||'');
    if(!s) return '';
    s=s.replace('/assets/img/interiors/','/assets/img/interiors/s/');
    return s.replace(/\.(jpe?g|png)$/i,'.webp');
  }
  function fixImgs(root){
    if(!root) return;
    var im=root.querySelectorAll('img.sc-photo[data-fb]');
    for(var i=0;i<im.length;i++){
      (function(im){
        im.addEventListener('error',function(){
          var fb=im.getAttribute('data-fb');
          if(fb){ im.removeAttribute('data-fb'); im.src=fb; }
        });
      })(im[i]);
    }
  }
  function catLabel(d){
    var c=d.cats||[];
    if(c.indexOf('s+g')>=0) return T.both;
    if(c.indexOf('g')>=0) return T.gau;
    return T.scr;
  }
  function cardHTML(d){
    var label=catLabel(d);
    var box='position:relative;display:block;border-radius:10px;overflow:hidden;background:#0b0b0b;aspect-ratio:16/10';
    var ph='width:100%;height:100%;object-fit:cover;display:block;border-radius:0';
    var full='width:100%;height:100%;object-fit:contain;display:block;background:#0b0b0b';
    var bd='position:absolute;left:6px;top:6px;background:rgba(6,33,15,.82);color:#8ef0b0;font-size:11px;padding:3px 8px;border-radius:999px';
    var ask='position:absolute;left:50%;bottom:8px;transform:translateX(-50%);background:#8CC63E;color:#06140a;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;white-space:nowrap';
    /* كارت الجريد (قرار محمود، ٢ يناير): الرسمة فوق وصورة الصالون تحتها،
       زي صفحة العربية بالظبط. البادج بيفضل على الرسمة. */
    var phrow='display:block;border-radius:10px;overflow:hidden;background:#0b0b0b;aspect-ratio:16/9;margin-top:6px';
    return '<a class="screens-card has-photo" href="/screens/'+encodeURIComponent(d.b)+'/'+encodeURIComponent(screenSlug(d.b, d.id))+'">'+
      '<span class="sc-img" style="'+box+'">'+
        (d.img?'<img class="sc-draw" style="'+full+'" src="'+esc(d.img)+'" alt="" loading="lazy" decoding="async">':
          (d.p?'<img class="sc-photo" style="'+ph+'" src="'+esc(webpOf(d.p))+'" data-fb="'+esc(d.p)+'" alt="" loading="lazy" decoding="async">':'<span class="sc-nophoto" style="display:grid;place-items:center;height:100%;color:#8fa39a;font-size:12px">'+esc(T.needPhoto)+'</span>'))+
        '<span class="sc-badge" style="'+bd+'">'+esc(label)+'</span>'+
        ((d.img&&d.p)?'':'')+
        (d.p||d.img?'':'<span class="sc-ask" style="'+ask+'">'+esc(T.ask)+'</span>')+
      '</span>'+
      ((d.img&&d.p)?'<span class="sc-photo-row" style="'+phrow+'"><img class="sc-photo" style="'+ph+'" src="'+esc(webpOf(d.p))+'" data-fb="'+esc(d.p)+'" alt="" loading="lazy" decoding="async"></span>':'')+
      '<span class="screens-name">'+esc(d.m)+'</span>'+
      (yearsText(d)?'<span class="screens-years">'+esc(yearsText(d))+'</span>':'')+'</a>';
  }
  var POPCACHE=null;
  function popular(){
    if(POPCACHE) return POPCACHE;
    var out=[];
    POP.forEach(function(id){
      var best=null,by=-1;
      D.forEach(function(d){
        if(d.b!==id||!d.p) return;
        var yr=(d.y&&d.y.length)?d.y[d.y.length-1][1]:0;
        if(!best||yr>by){ best=d; by=yr; }
      });
      if(best) out.push(best);
    });
    POPCACHE=out; return out;
  }
  /* الفلتر على النوع: الكارت اللي فيه شاشة وعدادات لازم يطلع تحت «شاشة»
     وتحت «عدادات» كمان. المطابقة الحرفية القديمة كانت بتخلي «عدادات» فاضي
     لأن مفيش كارت نوعه «عدادات» لوحده. */
  function hasCat(cats,c){
    if(!c) return true;
    var a=cats||[];
    if(c==='s') return a.indexOf('s')>=0 || a.indexOf('s+g')>=0;
    if(c==='g') return a.indexOf('g')>=0 || a.indexOf('s+g')>=0;
    return a.indexOf(c)>=0;
  }
  function paintRes(){
    var list=D.filter(function(d){
      if(st.b && d.b!==st.b) return false;
      if(st.m && d.id!==st.m) return false;
      if(!hasCat(d.cats,st.c)) return false;
      if(st.y && !covers(d,+st.y)) return false;
      return true;
    });
    if(!list.length){ R.innerHTML='<p class="muted">'+T.none+'</p>'; return; }
    CUR=list; SHOWN=0;
    /* عدد الموديلات في القسم مكتوب صريح (طلب ٢ يناير) */
    try{
      var oldCnt=document.getElementById('scrTotal'); if(oldCnt) oldCnt.remove();
      var cntEl=document.createElement('p'); cntEl.id='scrTotal'; cntEl.className='scr-total';
      cntEl.textContent=CUR.length+(document.documentElement.lang==='en'?' models':' موديل');
      R.parentNode.insertBefore(cntEl,R);
    }catch(e){}
    R.innerHTML=(st.b?'':'<p class="scr-hint">'+esc(T.hint)+'</p>')+'<div class="scr-page" id="scrPage"></div><button type="button" class="btn ghost scr-more" id="scrMore" hidden></button>';
    more();
  }
  var PAGE=120, CUR=[], SHOWN=0;
  function more(){
    var host=document.getElementById('scrPage'), btn=document.getElementById('scrMore');
    if(!host) return;
    var next=CUR.slice(SHOWN,SHOWN+PAGE);
    SHOWN+=next.length;
    host.insertAdjacentHTML('beforeend', next.map(cardHTML).join(''));
    fixImgs(host);
    if(btn){
      var left=CUR.length-SHOWN;
      btn.hidden=left<=0;
      btn.textContent=(en?'Show more':'شوف المزيد')+(left>0?' ('+left+')':'');
    }
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('#scrMore'):null;
    if(b) more();
  });
  function chip(attr,val,label,on){
    return '<button type="button" class="scr-chip'+(on?' on':'')+'" '+attr+'="'+esc(val)+'" aria-pressed="'+(on?'true':'false')+'">'+esc(label)+'</button>';
  }
  function paintBrandChips(){
    var names={}; brands.forEach(function(b){ names[b.id]=b.name; });
    var html='';
    if(azL){
      brands.forEach(function(b){ if(String(b.id||'').charAt(0).toUpperCase()===azL) html+=chip('data-brand',b.id,b.name,st.b===b.id); });
      if(st.b) html+=chip('data-brand','',T.clear,false);
      Chips.innerHTML=html; return;
    }
    POP.forEach(function(id){ if(!names[id]) return; html+=chip('data-brand',id,names[id],st.b===id); });
    if(st.b) html+=chip('data-brand','',T.clear,false);
    Chips.innerHTML=html;
  }
  function paintModelChips(){
    if(!st.b){ Mwrap.hidden=true; Mchips.innerHTML=''; return; }
    var list=D.filter(function(d){return d.b===st.b;});
    if(!list.length){ Mwrap.hidden=true; return; }
    Mwrap.hidden=false;
    var html=chip('data-model','',T.all,!st.m);
    list.forEach(function(d){ html+=chip('data-model',d.id,d.m,st.m===d.id); });
    Mchips.innerHTML=html;
  }
  function paintYearChips(){
    var list=D.filter(function(d){return d.b===st.b && (!st.m || d.id===st.m);});
    var ys=[];
    list.forEach(function(d){(d.y||[]).forEach(function(r){for(var v=r[0];v<=r[1];v++) ys.push(v);});});
    ys=ys.filter(function(v,i){return ys.indexOf(v)===i;}).sort(function(a,b){return b-a;});
    if(!st.b||!ys.length){ Ywrap.hidden=true; Ychips.innerHTML=''; return; }
    Ywrap.hidden=false;
    var html=chip('data-year','',T.anyY,!st.y);
    ys.forEach(function(v){ html+=chip('data-year',String(v),String(v),String(st.y)===String(v)); });
    Ychips.innerHTML=html;
  }
  function paintSuggest(){
    var t=q.trim().toLowerCase();
    var qx=document.getElementById('scrQx'); if(qx) qx.hidden=!t;
    if(!t){ QRes.hidden=true; QRes.innerHTML=''; return; }
    var toks=t.split(/\s+/).filter(Boolean);
    function hay(d){ return (String(d.bn||d.b)+' '+String(d.m)+' '+(yearsText(d)||'')).toLowerCase(); }
    var hits=D.filter(function(d){
      var h=hay(d);
      return toks.every(function(k){ return h.indexOf(k)>=0; });
    }).slice(0,12);
    if(!hits.length){ QRes.innerHTML='<p class="sr-empty" role="status">'+esc(T.noRes)+'</p>'; QRes.hidden=false; return; }
    QRes.innerHTML=hits.map(function(d){
      return '<a class="sr-item" href="/screens/'+encodeURIComponent(d.b)+'/'+encodeURIComponent(screenSlug(d.b, d.id))+'">'+
        '<span><span class="sr-name" dir="ltr">'+esc(d.bn||d.b)+' '+esc(d.m)+'</span>'+
        '<span class="sr-brand">'+esc(d.bn||d.b)+'</span></span>'+
        '<span class="sr-years" dir="ltr">'+esc(yearsText(d)||'')+'</span></a>';
    }).join('');
    QRes.hidden=false;
  }
  Chips.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-brand]'):null;
    if(!b) return;
    var id=b.getAttribute('data-brand')||'';
    st.b=(id===st.b)?'':id; st.m=''; st.y='';
    paintBrandChips(); paintModelChips(); paintYearChips(); paintRes();
  });
  Mchips.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-model]'):null;
    if(!b) return;
    st.m=b.getAttribute('data-model')||''; st.y='';
    paintModelChips(); paintYearChips(); paintRes();
  });
  Ychips.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-year]'):null;
    if(!b) return;
    st.y=b.getAttribute('data-year')||'';
    paintYearChips(); paintRes();
  });
  Q.addEventListener('input',function(){ q=String(Q.value||''); paintSuggest(); });
  Q.addEventListener('keydown',function(e){ if(e.key==='Escape'){ Q.value=''; q=''; paintSuggest(); } });
  var Qx=document.getElementById('scrQx');
  if(Qx) Qx.addEventListener('click',function(){ Q.value=''; q=''; paintSuggest(); Q.focus(); });
  document.addEventListener('click',function(e){
    if(!QRes.hidden && !QRes.contains(e.target) && e.target!==Q) { QRes.hidden=true; }
  });
  /* ---------- كارت الاختيار: ماركة/موديل/فئة/سنة + شريط A–Z ---------- */
  var SB=document.getElementById('scrBrand'), SM=document.getElementById('scrModel'),
      SC=document.getElementById('scrCat'), SY=document.getElementById('scrYear'),
      SG=document.getElementById('scrGo'), AZ=document.getElementById('scrAz');
  var azL='';
  function fillModels(){
    if(!SM) return;
    if(!st.b){ SM.innerHTML='<option value="">'+(window.matchMedia&&window.matchMedia('(max-width:759px)').matches?(en?'Choose':'اختار'):T.all)+'</option>'; SM.disabled=true; SM.value=''; return; }
    SM.disabled=false;
    var list=D.filter(function(d){return d.b===st.b;});
    SM.innerHTML='<option value="">'+(window.matchMedia&&window.matchMedia('(max-width:759px)').matches?(en?'Choose':'اختار'):T.all)+'</option>'+list.map(function(d){return '<option value="'+esc(d.id)+'">'+esc(d.m)+'</option>';}).join('');
    SM.value=st.m||'';
  }
  function fillYears(){
    if(!SY) return;
    var list=D.filter(function(d){return d.b===st.b && (!st.m||d.id===st.m);});
    var ys=[]; list.forEach(function(d){(d.y||[]).forEach(function(r){for(var v=r[0];v<=r[1];v++) ys.push(v);});});
    ys=ys.filter(function(v,i){return ys.indexOf(v)===i;}).sort(function(a,b){return b-a;});
    SY.innerHTML='<option value="">'+T.anyY+'</option>'+ys.map(function(v){return '<option value="'+v+'">'+v+'</option>';}).join('');
    SY.value=st.y||'';
  }
  function syncPickers(){ if(SB) SB.value=st.b||''; fillModels(); if(SC) SC.value=st.c||''; fillYears(); }
  function repaintAll(){ syncPickers(); paintBrandChips(); paintModelChips(); paintYearChips(); paintRes(); }
  if(SB) SB.addEventListener('change',function(){ st.b=SB.value||''; st.m=''; st.y=''; azL=''; repaintAll(); paintAz(); });
  /* ---------- بانل الماركة: زرار بيفتح قايمة فيها شريط A–Z فوق ----------
     الـselect نفسه بيفضل في الصفحة (مخفي) وهو اللي شايل القيمة، فأي كود
     بيقرا SB.value أو بيسمع change بيفضل شغال زي ما هو. الشكل نفس بانل
     الماركة في الرئيسية (.sel-pop.is-brand). (٢ يناير) */
  (function brandPanel(){
    if(!SB || !SB.parentNode) return;
    var wrap=SB.parentNode;
    SB.style.display='none';
    var btn=document.createElement('button');
    btn.type='button'; btn.id='scrBrandBtn'; btn.className='sel-inp bp-btn';
    btn.setAttribute('aria-haspopup','listbox'); btn.setAttribute('aria-expanded','false');
    var pop=document.createElement('div');
    pop.className='sel-pop is-brand'; pop.id='scrBrandPop'; pop.hidden=true;
    pop.innerHTML='<ul class="sel-list" id="scrBrandList" role="listbox" aria-label="'+(en?'Make':'الماركة')+'"></ul>'+
      '<div class="sel-rail" id="scrBrandRail" role="group" aria-label="'+(en?'Make letters':'حروف الماركات')+'"></div>';
    wrap.appendChild(btn); wrap.appendChild(pop);
    var railLetter='';
    function opts(){
      var out=[];
      for(var i=0;i<SB.options.length;i++){
        var o=SB.options[i];
        if(!o.value) continue;
        out.push({v:o.value,n:(o.textContent||'').trim()});
      }
      return out;
    }
    function label(){
      var o=SB.options[SB.selectedIndex];
      btn.textContent=(o&&o.value)?(o.textContent||'').trim():(en?'Make':'الماركة');
      btn.classList.toggle('has-val',!!(o&&o.value));
    }
    function initial(n){ var c=String(n||'').trim().charAt(0).toUpperCase(); return /[A-Z]/.test(c)?c:'#'; }
    /* كارت الماركة في البانل ده لازم يبقى نفس كارت بانل الرئيسية بالحرف:
       لوجو + اسم لاتيني + اسم عربي + عدد الموديلات. اللوجوهات والأسماء
       بتتجاب من نفس ملفات الموقع، وبتتحمّل مرة واحدة أول ما البانل يتفتح. */
    var LOGOS=null, BNAMES=null, ARNAMES=null, metaAsked=false, metaWait=[];
    function meta(cb){
      if(LOGOS!==null&&BNAMES!==null&&ARNAMES!==null){cb();return;}
      metaWait.push(cb);
      if(metaAsked) return;
      metaAsked=true;
      var left=3;
      function done(){ if(--left>0) return; var q=metaWait; metaWait=[]; q.forEach(function(f){try{f();}catch(e){}}); }
      fetch('/assets/data/brand-logos.json').then(function(r){return r.json()})
        .then(function(j){LOGOS=(j&&j.brands)||{};}).catch(function(){LOGOS={};}).then(done);
      fetch('/assets/data/brand-names.json').then(function(r){return r.json()})
        .then(function(j){BNAMES=(j&&j.names)||{};}).catch(function(){BNAMES={};}).then(done);
      /* الأسماء العربية من الكتالوج نفسه (brand-names.json لاتيني بس). */
      fetch('/assets/data/brand-names-ar.json').then(function(r){return r.json()})
        .then(function(j){ARNAMES=(j&&j.names)||{};}).catch(function(){ARNAMES={};}).then(done);
    }
    var BRANDCOUNT=null;
    function brandCount(id){
      if(BRANDCOUNT===null){
        BRANDCOUNT={};
        try{
          var raw=document.getElementById('scrData');
          var rows=raw?JSON.parse(raw.textContent||'[]'):[];
          for(var i=0;i<rows.length;i++){ var k=rows[i].b; BRANDCOUNT[k]=(BRANDCOUNT[k]||0)+1; }
        }catch(e){}
      }
      return BRANDCOUNT[id]||0;
    }
    function cardHTML(o){
      var L=(LOGOS&&LOGOS[o.v])||null;
      /* brand-names.json بيرجع نص واحد لكل ماركة (مش كائن) — لو كائن بناخد
         منه الحقل، ولو نص بنستخدمه زي ما هو، ولو مفيش بنقع على نص الاختيار. */
      var nm=(BNAMES&&BNAMES[o.v]);
      var latin=(typeof nm==='string'?nm:(nm&&(nm.en||nm.latin||nm.name)))||o.n||'';
      var mark=L&&L.file
        ? '<span class="bl'+(L.plate==='dark'?' is-dark':'')+'"><img src="/'+String(L.file).replace(/^\//,'')+'" alt="" loading="lazy" decoding="async"></span>'
        : '<span class="bl is-empty'+(latin?' has-name':'')+'">'+(latin?'<span class="bl-name" dir="ltr">'+esc(latin)+'</span>':'')+'</span>';
      var n=brandCount(o.v);
      var arName=(ARNAMES&&ARNAMES[o.v])||'';
      return '<li role="option" data-b="'+esc(o.v)+'"'+(o.v===SB.value?' class="is-on" aria-selected="true"':'')+'>'+
        mark+'<span class="t-txt">'+
          (latin?'<span class="t-en" dir="ltr">'+esc(latin)+'</span>':'')+
          '<span class="t-ar">'+esc(arName||o.n)+'</span>'+
          (n?'<span class="t-n">'+n+' '+(en?'models':'موديل')+'</span>':'')+
        '</span></li>';
    }
    function paintList(){
      var list=opts().filter(function(o){ return !railLetter || initial(o.n)===railLetter; });
      var box=document.getElementById('scrBrandList');
      if(!box) return;
      if(!list.length){ box.innerHTML='<li class="is-empty" aria-disabled="true">'+(en?'No make here':'مفيش ماركة بالحرف ده')+'</li>'; return; }
      if(LOGOS===null||BNAMES===null||ARNAMES===null){
        meta(paintList);
        box.innerHTML=list.map(function(o){ return '<li role="option" data-b="'+esc(o.v)+'"><span class="t-ar">'+esc(o.n)+'</span></li>'; }).join('');
        return;
      }
      box.innerHTML=list.map(cardHTML).join('');
    }
    function paintRail(){
      var have={};
      opts().forEach(function(o){ have[initial(o.n)]=1; });
      var letters=Object.keys(have).sort(function(a,b){
        if(a==='#') return 1; if(b==='#') return -1; return a<b?-1:1; });
      document.getElementById('scrBrandRail').innerHTML=
        '<button type="button" class="sr-all'+(railLetter?'':' is-on')+'" data-letter="">'+(en?'ALL':'كل')+'</button>'+
        letters.map(function(L){ return '<button type="button" class="sr-l'+(railLetter===L?' is-on':'')+'" data-letter="'+L+'">'+L+'</button>'; }).join('');
    }
    /* على الموبايل البانل شيت من تحت؛ مكانه بيتحسب من الخانة نفسها عشان
       ما يغطّيش صف الفلاتر ولا زرار الماركة (كان بيبدأ قبل نهاية الخانة
       بـ٢٨ بكسل على ٣٩٠). (٢ يناير) */
    function place(){
      if(window.innerWidth>760){ pop.style.removeProperty('top'); pop.style.removeProperty('bottom'); pop.style.removeProperty('max-height'); return; }
      var r=btn.getBoundingClientRect(), vh=window.innerHeight;
      /* البانل لازم يبان كامل جوه الشاشة **من غير ما يغطي الخانة**:
         الارتفاع بيتحسب من آخر الخانة لآخر الشاشة، ولو مفيش مكان تحته
         بيفتح فوقه. (٢ يناير) */
      var fb=Math.round(r.bottom);
      var space=vh-fb-8;
      var maxH, top;
      if(space>=240){
        top=fb; maxH=Math.min(420, space);
      }else{
        maxH=Math.min(420, Math.round(r.top)-16);
        if(maxH<160) maxH=Math.min(420, vh-16);
        top=Math.max(8, Math.round(r.top)-8-maxH);
      }
      /* important إلزامي: قاعدة .scr-pick .sel-pop.is-brand{top:calc(100%+6px)
         !important} بتتغلب على الستايل المباشر، وكانت بتحط top = ارتفاع الشاشة+6
         (يعني البانل بره الشاشة على الموبايل). (٢ يناير) */
      pop.style.setProperty('top', top+'px', 'important');
      pop.style.setProperty('bottom', 'auto', 'important');
      pop.style.setProperty('max-height', maxH+'px', 'important');
    }
    function open(){ pop.hidden=false; btn.setAttribute('aria-expanded','true'); place(); paintRail(); paintList(); }
    window.addEventListener('resize',function(){ if(!pop.hidden) place(); });
    function close(){ pop.hidden=true; btn.setAttribute('aria-expanded','false'); }
    btn.addEventListener('click',function(e){ e.stopPropagation(); pop.hidden?open():close(); });
    pop.addEventListener('click',function(e){
      e.stopPropagation();
      var L=e.target.closest?e.target.closest('[data-letter]'):null;
      if(L){ railLetter=L.getAttribute('data-letter')||''; paintRail(); paintList(); return; }
      var it=e.target.closest?e.target.closest('[data-b]'):null;
      if(it){ SB.value=it.getAttribute('data-b')||''; label(); close();
        SB.dispatchEvent(new Event('change',{bubbles:true})); }
    });
    document.addEventListener('click',function(e){ if(!pop.hidden && !pop.contains(e.target) && e.target!==btn) close(); });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape' && !pop.hidden) close(); });
    SB.addEventListener('change',function(){ label(); });
    label();
  })();
  if(SM) SM.addEventListener('change',function(){ st.m=SM.value||''; st.y=''; syncPickers(); paintModelChips(); paintYearChips(); paintRes(); });
  if(SC) SC.addEventListener('change',function(){ st.c=SC.value||''; paintCats(); paintRes(); });
  if(SY) SY.addEventListener('change',function(){ st.y=SY.value||''; paintYearChips(); paintRes(); });
  if(SG) SG.addEventListener('click',function(){ paintRes(); var t=document.getElementById('scrRes'); if(t&&t.scrollIntoView) t.scrollIntoView({behavior:'smooth',block:'start'}); });
  function paintAz(){
    if(!AZ) return;
    var have={};
    brands.forEach(function(b){ var c=String(b.id||'').charAt(0).toUpperCase(); if(c>='A'&&c<='Z') have[c]=1; });
    var letters=Object.keys(have).sort();
    AZ.innerHTML='<button type="button" class="az'+(azL?'':' on')+'" data-az="">'+(en?'All':'كل')+'</button>'+
      letters.map(function(L){ return '<button type="button" class="az'+(azL===L?' on':'')+'" data-az="'+L+'">'+L+'</button>'; }).join('');
  }
  if(AZ) AZ.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-az]'):null; if(!b) return;
    azL=b.getAttribute('data-az')||'';
    st.b=''; st.m=''; st.y=''; repaintAll(); paintAz();
  });
  function paintCats(){
    var C=document.getElementById('scrCats'); if(!C) return;
    var bs=C.querySelectorAll('[data-cat]');
    for(var i=0;i<bs.length;i++){
      var v=bs[i].getAttribute('data-cat')||'';
      var on=(v===st.c);
      bs[i].className='scr-chip'+(on?' on':'');
      bs[i].setAttribute('aria-pressed',on?'true':'false');
    }
  }
  var Cats=document.getElementById('scrCats');
  if(Cats) Cats.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('[data-cat]'):null; if(!b) return;
    var v=b.getAttribute('data-cat')||'';
    st.c=(v===st.c)?'':v;
    if(SC) SC.value=st.c;
    paintCats(); paintRes();
  });
  syncPickers(); paintAz(); paintCats();
  paintBrandChips(); paintModelChips(); paintYearChips(); paintRes();
})();
`.replace('__SCREEN_SLUG_FIX__', JSON.stringify(SLUG_FIX));

/* صورة الكارت في قسم الشاشات: من الكارت نفسه (حقل image)، مفيش أي قراءة
   من الكتالوج هنا. القسم بقى نسخة مستقلة، وتعديل عربية في الكتالوج ما
   بيغيّرش حاجة فيه. */
function cardArtFn(doc) {
  const map = new Map();
  for (const c of ((doc && doc.cards) || [])) if (c && c.modelId && c.image) map.set(c.modelId, c.image);
  return function (mid) { return map.get(mid) || ''; };
}

function screensBody(doc, en, drawFor, photoFor, draws) {
  /* كروت الكهربائي مش بتظهر في /screens — مكانها قسم الكهربا (طلب محمود، ٢ يناير). */
  const cards = ((doc && Array.isArray(doc.cards)) ? doc.cards : []).filter(function (c) { return !(c && c.electric); });
  const T = en
    ? { h1: 'Screens & gauges', p: 'Pre-cut TPU protectors for the touchscreen, the digital cluster and the piano-black surfaces. Pick your make to see its models.',
        ph: 'Search by make or model', empty: 'Screen cards are being added now. Check back shortly.',
        model: 'Model', year: 'Year', letters: 'Make letters' }
    : { h1: 'الشاشات والعدادات', p: 'فيلم TPU مقصوص لحماية شاشة اللمس والعدادات الرقمية والبيانو بلاك. اختار ماركتك وشوف موديلاتها.',
        ph: 'دوّر بالماركة أو الموديل', empty: 'كروت الشاشات بتتضاف دلوقتي. ارجع لنا بعد شوية.',
        model: 'الموديل', year: 'السنة', letters: 'حروف الماركات' };
  let out = '<article class="guide screens-page"><h1>' + T.h1 + '</h1><p>' + T.p + '</p>' +
    /* «احجز معاد»: الصفحة دي ملهاش بلوك إتمام طلب (الاختيارات على صفحة
       الموديل)، فالزرار بيقف جنب المقدمة وبيوصل لنفس صفحة الحجز. */
    '<p class="scr-book-row"><a class="scr-book" href="/book">' + (en ? 'Book an appointment' : 'احجز معاد') + '</a></p>';
  if (!cards.length) return out + '<p class="muted">' + T.empty + '</p></article>';
  /* بحث ظاهر فوق (مش بوب-أب مخفي): مربع كتابة + شيبس ماركات + شيبس موديلات/سنين،
     والكارت بيوري صورة صالون الموديل نفسه (طلب محمود، ٣١ ديسمبر). */
  const data = cards.map(function (c) {
    const ys = (c.years || []).map(function (r) { return Array.isArray(r) ? r : [r, r]; });
    return { b: c.brand, bn: c.brandName || c.brand, m: c.model, id: c.modelId, y: ys,
             /* الرسمة بتتجاب من صفحة الموديل نفسها: كارت الشاشة اسمه في خط الإنتاج
                `<handle>-screen` وده مش اسم كارت في الكتالوج، فالربط بيحصل بالـmodelId. */
             /* الرسمة هي المنتج: صورة الكارت بقت رسمة الموديل من المانيفست،
                وصورة الصالون بترجع بس للموديل اللي لسه من غير رسمة (طلب محمود، ٢ يناير). */
             /* الرسمة الأول دايمًا: المانيفست بيكسب على cards2. cards2 fallback
                للمفتاح اللي مش في المانيفست بس (طلب محمود، ٢ يناير). */
             img: DRAWINGS_ON ? ((draws && draws[c.modelId] ? (draws[c.modelId].src || (draws[c.modelId].file ? '/assets/img/screens/' + draws[c.modelId].file + '?v=4' : '') || ('/assets/img/screens/' + c.modelId + '.png')) : '') || (drawFor && drawFor(c.modelId)) || c.image || '') : '', p: c.photo ? (c.photo.charAt(0) === '/' ? c.photo : '/' + c.photo) : ((photoFor && photoFor(c.modelId)) || ''), k: c.photoKind || 'none', n: c.piecesN || 1,
             cats: Array.isArray(c.cats) ? c.cats : [] };
  });
  /* نفس كارت الرئيسية بالحرف: مربع بحث فوق، وتحته صف واحد ماركة/موديل/فئة/سنة/زر. */
  const seenB = {}, brandOpts = [];
  data.forEach(function (d) { if (!seenB[d.b]) { seenB[d.b] = 1; brandOpts.push({ id: d.b, n: d.bn || d.b }); } });
  brandOpts.sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'ar', { sensitivity: 'base' }); });
  out += '<div class="scr-pick scr-card" id="scrCard">' +
    '<div class="scr-search ss-bar">' +
    '<svg class="hs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg>' +
    '<input id="scrQ" type="search" dir="auto" autocomplete="off" placeholder="' + T.ph + '" aria-label="' + (en ? 'Search' : 'بحث') + '">' +
        '</div>' +
    '<div class="ss-results scr-qres" id="scrQRes" hidden></div>' +
    '<div class="sel-row" id="scrRow">' +
      '<label class="sel-f"><span class="sel-lbl">' + (en ? 'Make' : 'الماركة') + '</span><select class="sel-inp" id="scrBrand"><option value="">' + (en ? 'Choose' : 'اختار') + '</option>' +
        brandOpts.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.n) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="sel-f"><span class="sel-lbl">' + (en ? 'Model' : 'الموديل') + '</span><select class="sel-inp" id="scrModel"><option value="">' + (en ? 'Choose' : 'اختار') + '</option></select></label>' +
      '<label class="sel-f"><span class="sel-lbl">' + (en ? 'Category' : 'الفئة') + '</span><select class="sel-inp" id="scrCat">' +
        '<option value="">' + (en ? 'Choose' : 'اختار') + '</option>' +
        '<option value="s">' + (en ? 'Screen' : 'شاشة') + '</option>' +
        '<option value="g">' + (en ? 'Gauges' : 'عدادات') + '</option>' +
        '<option value="s+g">' + (en ? 'Screen + gauges' : 'شاشة + عدادات') + '</option>' +
      '</select></label>' +
      '<label class="sel-f"><span class="sel-lbl">' + (en ? 'Year' : 'السنة') + '</span><select class="sel-inp" id="scrYear"><option value="">' + (en ? 'All years' : 'كل السنين') + '</option></select></label>' +
      '<button class="btn btn-primary" id="scrGo" type="button">' + (en ? 'See the kit' : 'شوف الكيت') + '</button>' +
    '</div>' +
    '<div class="screens-az" id="scrAz" role="group" aria-label="' + T.letters + '"></div>' +
    '<div class="scr-chips scr-cats" id="scrCats" role="group" aria-label="' + (en ? 'Type' : 'النوع') + '">' +
      [['', (en ? 'All types' : 'كل الأنواع')], ['s', (en ? 'Screen' : 'شاشة')], ['g', (en ? 'Gauges' : 'عدادات')], ['s+g', (en ? 'Screen + gauges' : 'شاشة + عدادات')]]
        .map(function (c) { return '<button type="button" class="scr-chip" data-cat="' + c[0] + '" aria-pressed="false">' + esc(c[1]) + '</button>'; }).join('') +
    '</div>' +
    '<div class="scr-chips" id="scrChips" role="group" aria-label="' + T.letters + '"></div>' +
    '<div class="scr-sub" id="scrMwrap" hidden><span class="scr-sub-lab">' + T.model + '</span><div class="scr-chips" id="scrMchips"></div></div>' +
    '<div class="scr-sub" id="scrYwrap" hidden><span class="scr-sub-lab">' + T.year + '</span><div class="scr-chips" id="scrYchips"></div></div>' +
    '<div class="screens-grid scr-res" id="scrRes" aria-live="polite"></div></div>' +
    '<script type="application/json" id="scrData">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>' +
    '<script src="/screens.js" defer></script>';
  return out + '</article>';
}

/* صفحة شاشة لموديل واحد: كارت الشاشة + بيانات العربية + أزرار التواصل/الشحن/
   التركيب. مفيش أي ذكر للكيت الداخلي هنا — القسم ده للشاشات والعدادات بس. */
function screenItemBody(card, en, draw, photoFor, draws) {
  if (!card) return '';
  const brand = card.brandName || card.brand || '';
  const yrs = (card.years || []).map(function (s) { return Array.isArray(s) ? (s[0] === s[1] ? String(s[0]) : s[0] + '-' + s[1]) : s; }).join(' · ');
  const t = en
    ? { back: 'Screens &amp; gauges', title: 'Screen & gauge protection', material: 'Material', materialV: 'Transparent TPU, self-healing', pieces: 'Pieces', piecesV: 'Pre-cut to the screen and the cluster of this model', warranty: 'Warranty', warrantyV: '5 years on the film', fit: 'Fitting', fitV: 'Fitting at our branch, fitting at your home, or parts shipped', wa: 'Ask on WhatsApp', ship: 'Shipping', fit2: 'Book fitting', kit: 'Interior kit for this model' }
    : { back: 'الشاشات والعدادات', title: 'حماية الشاشة والعدادات', material: 'الماتريال', materialV: 'TPU شفاف بيلحم نفسه', pieces: 'القطع', piecesV: 'مقصوصة على شاشة وعدادات الموديل ده بالظبط', warranty: 'الضمان', warrantyV: '٥ سنين على الفيلم', fit: 'التركيب', fitV: 'تركيب في الفرع أو تركيب عند المنزل أو شحن القطع', wa: 'اسأل على واتساب', ship: 'الشحن', fit2: 'احجز تركيب', kit: 'كيت الحماية الداخلي للموديل ده' };
  const wa = 'https://wa.me/201147020100?text=' + encodeURIComponent((en ? 'Hi, I want the screen protector for ' : 'أهلاً، عايز حماية الشاشة لـ') + brand + ' ' + card.model);
  let h = '<article class="guide screens-page screens-item">';
  h += '<p><a class="screens-back" href="/screens">&larr; ' + t.back + '</a></p>';
  h += '<h1>' + esc(brand + ' ' + card.model) + (yrs ? ' <span class="screens-years">' + esc(yrs) + '</span>' : '') + '</h1>';
  h += '<p class="muted">' + esc(t.title) + '</p>';
  const heroAlt = esc(brand + ' ' + card.model + ' ' + (en ? 'screen protector' : 'حماية الشاشة'));
  /* الصورة الأساسية في صفحة الشاشة هي الرسمة (زي القايمة وزي صفحة الموديل)،
     وصورة الصالون تتحتها بلافتة «الداخلية». «اسألنا» تفضل بس للموديل اللي
     فعلاً مفيش له رسمة منشورة. */
  const ph = card.photo ? (card.photo.charAt(0) === '/' ? card.photo : '/' + card.photo) : ((photoFor && photoFor(card.modelId)) || '');
  /* صفحة /screens بتعرض رسمة الشاشة والعدادات بس (طلب محمود، ١ يناير).
     رسمة الطقم الكامل (card.image / draw) ممنوعة هنا — الطقم مكانه صفحة
     الكيت. لحد ما الرسمة الجديدة توصل كأصل، المكان محجوز من غير بلوب. */
  /* أصول الرسمات من مولّد الكروت: assets/img/screens/<file> مع مانيفست
     screens-drawings.json. أي موديل ملهوش أصل = مفيش رسمة خالص (مفيش بلوك). */
  const dEntry = draws && card.modelId ? draws[card.modelId] : null;
  /* الرسمة: مسار كامل لو المانيفست قاله (src، لملفات screens2 المولّدة)،
     وإلا ملف PNG في assets/img/screens. */
  const drawing = !DRAWINGS_ON ? ''
    : ((dEntry && dEntry.src) ? dEntry.src
      : ((dEntry && dEntry.file) ? ('/assets/img/screens/' + dEntry.file + '?v=4') : (card.screenDraw || '')));
  /* الترتيب (طلب محمود، ١ يناير): الاسم، صورة الصالون، الرسمة، المستطيلات،
     إتمام الطلب. الرسمة تتحط بس لما أصلها يوصل، والنسخة الشفافة هي اللي
     بتتعرض على الخلفية الغامقة. غير كده مكانها مخفي — مفيش بلوك فاضي. */
  if (drawing) {
    h += '<div class="screens-hero scr-hero-draw" data-draw-slot="' + esc(card.modelId || '') + '"><img src="' + drawing + '" alt="' + heroAlt + '" loading="eager" decoding="async" onerror="this.closest(\'[data-draw-slot]\').style.display=\'none\'"></div>';
  }
  if (ph) {
    h += '<figure class="screens-interior" style="margin:0 0 14px">' +
      '<img src="' + ph + '" alt="' + esc(brand + ' ' + card.model + ' ' + (en ? 'interior' : 'الصالون')) + '" loading="eager" decoding="async" style="width:100%;height:auto;border-radius:14px;display:block">' +
      '<figcaption style="font-size:13px;color:#cfdcd4;margin-top:6px">' + (en ? 'The interior' : 'الداخلية') + '</figcaption></figure>';
  } else if (!drawing) {
    h += '<div class="screens-hero" style="position:relative;min-height:0">' +
      '<span style="display:inline-block;background:#8CC63E;color:#06140a;font-weight:700;padding:8px 22px;border-radius:999px">' + (en ? 'Ask us' : 'اسألنا') + '</span>' +
      '</div>';
  }
  h += '<dl class="screens-specs">' +
    '<div><dt>' + t.material + '</dt><dd>' + t.materialV + '</dd></div>' +
    '<div><dt>' + t.pieces + '</dt><dd>' + t.piecesV + '</dd></div>' +
    '<div><dt>' + t.warranty + '</dt><dd>' + t.warrantyV + '</dd></div>' +
    '<div><dt>' + t.fit + '</dt><dd>' + t.fitV + '</dd></div>' +
    '</dl>';
  /* اختيارات القطع هنا: الشاشة والعدادات بس (طلب محمود، ١ يناير). عدد
     الاختيارات بيتبع الرسمة: موديل فيه شاشة بس = اختيار واحد، وفيه شاشة
     وعدادات = اختيارين. البيانو بلاك والطقم الكامل مش خيارات في القسم ده. */
  const cats = Array.isArray(card.cats) ? card.cats : [];
  /* عدد الاختيارات من مانيفست الرسمة نفسها (parts)، ولو مفيش مانيفست
     بنرجع لبيانات الكارت. */
  const mparts = (dEntry && Array.isArray(dEntry.parts)) ? dEntry.parts : null;
  const hasG = mparts ? mparts.indexOf('gauges') >= 0
                      : (cats.indexOf('g') >= 0 || cats.indexOf('s+g') >= 0);
  /* قرار محمود (٢ يناير): اختيار واحد بس على كل صفحات القطع والموديلات —
     «الطقم الكامل». الشاشة/العدادات مش اختيارات، القطع بتتعرض في الرسمة. */
  const pieceOpts = [{ id: 'full', ar: 'الطقم الكامل', en: 'Full kit' }];
  h += '<div class="screens-pick" id="scrParts"><h2>' + (en ? 'Pieces' : 'القطع') + '</h2><div class="scr-modes">' +
    pieceOpts.map(function (p) {
      return '<button type="button" class="scr-mode scr-piece" data-piece="' + p.id + '" data-label="' + esc(en ? p.en : p.ar) + '">' + esc(en ? p.en : p.ar) + '</button>';
    }).join('') +
    '</div></div>';
  /* إتمام الطلب بالتلات اختيارات (طلب محمود، ١ يناير): الفرع، الشحن، البيت.
     كل اختيار بيتكتب في نص رسالة الواتساب، والزر بيفضل شغال من غير أي حقول
     إجبارية. */
  const M = en
    ? { h: 'Complete the order', p: 'Pick how you want it, and the choice goes into the WhatsApp message.',
        branch: 'Fitted at our branch', ship: 'Shipping to all governorates', home: 'Fitted at your home', go: 'Complete the order on WhatsApp' }
    : { h: 'إتمام الطلب', p: 'اختار طريقة الاستلام، والاختيار بيدخل في رسالة واتساب.',
        branch: 'تركيب في الفرع', ship: 'شحن لجميع المحافظات', home: 'تركيب عند البيت', go: 'إتمام الطلب على واتساب' };
  h += '<div class="scr-order" id="scrOrder">' +
    '<h2>' + M.h + '</h2>' +
    '<div class="scr-modes" id="scrModes">' +
      '<button type="button" class="scr-mode" data-mode="branch" data-label="' + esc(M.branch) + '">' + esc(M.branch) + '</button>' +
      '<button type="button" class="scr-mode" data-mode="ship" data-label="' + esc(M.ship) + '">' + esc(M.ship) + '</button>' +
      '<button type="button" class="scr-mode" data-mode="home" data-label="' + esc(M.home) + '">' + esc(M.home) + '</button>' +
    '</div>' +
    '<p class="scr-order-p">' + M.p + '</p>' +
    '<a class="scr-go" id="scrwa" data-base="' + esc(wa) + '" data-model="' + esc(brand + ' ' + card.model + (yrs ? ' ' + yrs : '')) + '" href="' + wa + '" target="_blank" rel="noopener">' + M.go + '</a>' +
    /* «احجز معاد» جانب زرار إتمام الطلب (طلب محمود، ١ يناير): بيروح /book
       ومعه اسم العربية عشان الحقل يتكتب لوحده. */
    '<a class="scr-book" href="/book?model=' + encodeURIComponent(brand + ' ' + card.model + (yrs ? ' ' + yrs : '')) + '">' + (en ? 'Book an appointment' : 'احجز معاد') + '</a>' +
    /* سطر «الرسمة مش مقياس»: آخر حاجة تحت الأزرار بالحرف (طلب محمود، ٢ يناير). */
    '<p class="ap-scale-note">' + (en ? 'This drawing is not to scale. Trims differ in the car\'s own materials, so message us for details.' : 'الرسمة دي مش مقياس. الفئات بتختلف في خامات العربية نفسها، فابعتلنا واعرف تفاصيل أكتر.') + '</p>' +
    '</div>';
  return h + '</article>';
}

function warrantyCheckBody(en) {
  /* النص بيتكتب باللغة اللي العميل اختارها وقت الطلب. الصفحة دي مبنيّة على
     السيرفر، فلو النص عربي هنا وفيه data-i18n على القايمة بس، الصفحة بترجع
     عربي في نص فيلم إنجليزي. */
  if (en) {
    return '<article class="guide">' +
      '<h1>Warranty check</h1>' +
      '<p>Type the car plate or the phone number the fitting was booked with, and we will show you the warranty record: the car, the pieces, the fitting date and how much of the five years is left.</p>' +
      '<form id="wc" style="margin:18px 0;display:flex;gap:8px;flex-wrap:wrap">' +
      '<input id="wcq" type="text" inputmode="text" autocomplete="off" placeholder="Plate or phone number" style="flex:1 1 240px;padding:12px 14px;border:1px solid #dbe7df;border-radius:10px;font:inherit">' +
      '<button class="btn" type="submit" id="wcgo" style="padding:12px 20px">Check</button>' +
      '</form>' +
      '<p id="wcerr" class="err"></p>' +
      '<div id="wcres"></div>' +
      '<p class="muted" style="margin-top:18px">If nothing comes up, the number is not on our records or it is written differently. Message us on WhatsApp and we will look it up with you.</p>' +
      '</article>';
  }
  return '<article class="guide">' +
    '<h1>فحص الضمان</h1>' +
    '<p>اكتب رقم لوحة العربية أو رقم التليفون اللي اتعمل بيه التركيب، وهنقولك سجل الضمان بتاعك: العربية، والقطع، وتاريخ التركيب، وفاضل من الخمس سنين قد إيه.</p>' +
    '<form id="wc" style="margin:18px 0;display:flex;gap:8px;flex-wrap:wrap">' +
    '<input id="wcq" type="text" inputmode="text" autocomplete="off" placeholder="رقم اللوحة أو التليفون" style="flex:1 1 240px;padding:12px 14px;border:1px solid #dbe7df;border-radius:10px;font:inherit">' +
    '<button class="btn" type="submit" id="wcgo" style="padding:12px 20px">افحص</button>' +
    '</form>' +
    '<p id="wcerr" class="err"></p>' +
    '<div id="wcres"></div>' +
    '<p class="muted" style="margin-top:18px">لو مفيش نتيجة، يبقى الرقم مش مسجل عندنا أو مكتوب بشكل تاني. كلّمنا على واتساب وإحنا نشوفه معاك.</p>' +
    '<p style="margin-top:14px">عايز تعرف الضمان بيغطي إيه بالتفصيل؟ <a href="/guides/warranty-system">اقرا دليل الضمان</a>.</p>' +
    '</article>';
}

/* صفحة العنصر: زي صفحة العربية بالظبط في الفكرة - عنوان وصورة وسطر وسعر لو
   مفتوح، وأيقونات التواصل. رسالة الواتساب بتحمل اسم العنصر ولينك صفحته. */
function itemPageBody(s, it, en, wa, origin) {
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const t = en ? (it.titleEn || it.titleAr) : (it.titleAr || it.titleEn);
  const line = en ? (it.lineEn || it.lineAr) : (it.lineAr || it.lineEn);
  const price = (it.showPrice === false) ? '' : String(it.price || '').trim();
  const url = origin + '/' + s.slug + '/' + (it.slug || it.id);
  /* رسالة الواتساب بلغة المنتج نفسه: منتج من غير عنوان إنجليزي بيطلع برسالة
     عربية حتى لو الزائر متصفحه إنجليزي — رسالة إنجليزي باسم عربي مش مفهومة. */
  const msgEn = en && !!(it.titleEn || it.lineEn || it.descEn);
  const msg = (s.waMsg || (msgEn ? 'Hello, I want to ask about {item} from {section}' : 'السلام عليكم، عايز أسأل عن {item} من {section}'))
    .replace(/\{item\}/g, t || '').replace(/\{section\}/g, msgEn ? (s.titleEn || s.titleAr) : (s.titleAr || ''));
  const shots = (Array.isArray(it.images) && it.images.length ? it.images : (it.image ? [it.image] : []));
  const firstShot = shots.length ? origin + '/assets/img/banners/' + shots[0] : '';
  /* رسالة الواتساب: اسم المنتج + اللينك + صورة المنتج، زي ما طلب صاحب الموقع. */
  const waHref = 'https://wa.me/' + e(wa || '') + '?text=' + encodeURIComponent(msg + '\n' + url + (firstShot ? '\n' + firstShot : ''));
  const desc = en ? (it.descEn || it.descAr) : (it.descAr || it.descEn);
  const descHtml = String(desc || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean)
    .map(function (p) { return '<p>' + e(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  const img = shots.length
    ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:0 0 16px">' +
      shots.map(function (f) { return '<img src="/assets/img/banners/' + e(f) + '" alt="" loading="lazy" style="width:100%;height:auto;border-radius:14px;display:block">'; }).join('') + '</div>'
    : '';
  return '<article class="guide">' +
    '<p style="margin:0 0 6px"><a href="/' + e(s.slug) + '" style="color:#1f8b45;text-decoration:none;font-size:13.5px">' + e(en ? (s.titleEn || s.titleAr) : (s.titleAr || '')) + '</a></p>' +
    '<h1>' + e(t) + '</h1>' + img +
    (line ? '<p>' + e(line) + '</p>' : '') + descHtml +
    (price ? '<p style="font-weight:700;font-size:16px;margin:10px 0">' + (en ? 'Price: ' : 'السعر: ') + e(price) + '</p>' : '') +
    /* اسم الكلاس مش ap-acts عن قصد: الـCSS بيخفي .ap-acts لحد ما تطبيق الموقع
       يجهز (html:not(.is-app-ready))، والصفحة دي بتترندر من السيرفر والتطبيق
       مش بيعلّم عليها جاهزة — فالزرار كان موجود بس مخفي تمامًا. */
    '<div class="ip-acts" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">' +
      /* أزرار صفحة المنتج بتتحط على خلفية فاتحة، وأزرار الموقع في التصميم
         الغامق متظبطة على خلفية غامقة — فبتطلع باهتة ومش مقروءة. كل زرار هنا
         جايب لونه معاه عشان يبان على أي خلفية. */
      '<a class="btn btn-wa" style="background:#1f8b45 !important;color:#fff !important;border:1px solid #1f8b45 !important;font-weight:700" href="' + waHref + '" rel="noopener">' + (en ? 'Ask on WhatsApp' : 'اسأل على واتساب') + '</a>' +
      '<a class="btn btn-ghost" style="background:#fff !important;color:#12321f !important;border:1px solid #cfded4 !important" href="https://www.facebook.com/inshield" rel="noopener" target="_blank">فيسبوك</a>' +
      '<a class="btn btn-ghost" style="background:#fff !important;color:#12321f !important;border:1px solid #cfded4 !important" href="tel:01147020100">اتصل بنا</a>' +
    '</div></article>';
}

function sectionBodyHtml(s, en, wa) {
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const title = en ? (s.titleEn || s.titleAr) : (s.titleAr || s.titleEn);
  const text = en ? (s.body && (s.body.textEn || s.body.textAr)) : (s.body && (s.body.textAr || s.body.textEn));
  const paras = String(text || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean)
    .map(function (p) { return '<p>' + e(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  const imgs = ((s.body && s.body.images) || []).map(function (im) {
    return '<img src="/assets/img/banners/' + e(im) + '" alt="" loading="lazy" style="width:100%;height:auto;border-radius:14px;margin:14px 0">';
  }).join('');
  /* العناصر: مفيش فيها ولا حقل من حقول العربيات - عنوان، صورة، سطر، وسعر لو
     اتكتب. الجريد بيتظبط لوحده: عنصر واحد بياخد عرضه الطبيعي ومش بيبان مقصوص،
     وعنصرين بيقفوا جنب بعض على الديسكتوب وتحت بعض على الموبايل. */
  const items = (s.items || []).map(function (it) {
    const t = en ? (it.titleEn || it.titleAr) : (it.titleAr || it.titleEn);
    const line = en ? (it.lineEn || it.lineAr) : (it.lineAr || it.lineEn);
    const price = (it.showPrice === false) ? '' : String(it.price || '').trim();
    const cardShot = (Array.isArray(it.images) && it.images.length) ? it.images[0] : it.image;
    const img = cardShot ? '<img src="/assets/img/banners/' + e(cardShot) + '" alt="" loading="lazy" style="width:100%;height:190px;object-fit:cover;display:block">' : '';
    const waLink = 'https://wa.me/' + e(wa || '') + '?text=' + encodeURIComponent((en ? 'Hello, I want to ask about ' : 'السلام عليكم، عايز أسأل عن ') + (t || ''));
    return '<div style="border:1px solid #e3ece6;border-radius:14px;overflow:hidden;background:#fff;display:flex;flex-direction:column">' +
      img +
      '<div style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;flex:1">' +
      (t ? '<a href="/' + e(String(s.slug || '')) + '/' + e(String(it.slug || it.id || '')) + '" style="font-size:16px;font-weight:700;color:#12211a;text-decoration:none">' + e(t) + '</a>' : '') +
      (line ? '<span style="color:#4c6a58;font-size:13.5px;line-height:1.7">' + e(line) + '</span>' : '') +
      (price ? '<span style="font-weight:700;font-size:15px;color:#12211a">' + e(price) + '</span>' : '') +
      '<a class="btn btn-wa" href="' + waLink + '" rel="noopener" style="margin-top:auto;align-self:flex-start">' +
      (en ? 'Ask on WhatsApp' : 'اسأل على واتساب') + '</a>' +
      '</div></div>';
  }).join('');
  const grid = items
    ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:18px 0">' + items + '</div>'
    : '';
  /* السعر سطر لوحده تحت الكروت وفوق أيقونات التواصل. فاضي = السطر مش موجود
     خالص، مش مسافة ولا صفر. */
  /* السعر بيظهر لو مكتوب ومفتاحه مفتوح. المفتاح مقفول = السطر مش موجود
     خالص، والقيمة بتفضل متخزنة عشان ترجع زي ما هي. */
  const price = (s.showPrice === false) ? '' : String(s.price || '').trim();
  const priceLine = price
    ? '<p style="margin:14px 0 0;font-weight:700;font-size:16px">' + (en ? 'Price: ' : 'السعر: ') + e(price) + '</p>'
    : '';
  const cta = s.wa === false ? '' :
    '<p style="margin-top:18px"><a class="btn btn-wa" href="https://wa.me/' + e(wa || '') + '" rel="noopener">' +
    (en ? 'Message us on WhatsApp' : 'كلمنا على واتساب') + '</a></p>';
  return '<article class="guide"><h1>' + e(title) + '</h1>' + paras + imgs + grid + priceLine + cta + '</article>';
}

/* أسعار الموديلات: {handle: {v, show}}. مفتاح مقفول = السطر مش موجود خالص. */
async function readPrices(env) {
  try { const d = await kvJson(env, 'prices:v1'); return d && d.handles ? d : { version: 1, handles: {}, allOff: false }; }
  catch (e) { return { version: 1, handles: {}, allOff: false }; }
}
/* المفتاح الكبير بيقفل كل الأسعار على الموقع مرة واحدة. القيم نفسها ما بتتمسحش:
   القفل بيخفي، والفتح بيرجّع نفس الأرقام. */
function pricesHidden(doc) { return !!(doc && doc.allOff); }
function priceLine(p, en) {
  if (!p || p.show === false) return '';
  const v = String(p.v || '').trim();
  if (!v) return '';
  return '<p class="ap-price" style="margin:10px 0 0;font-weight:700;font-size:16px">' + (en ? 'Price: ' : 'السعر: ') + String(v).replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>';
}

async function bumpPublish(env, kind) {
  const at = new Date().toISOString();
  try {
    const cur = Number(await env.CATALOGUE_KV.get('admin:publish:count')) || 0;
    const next = cur + 1;
    await env.CATALOGUE_KV.put('admin:publish:count', String(next));
    await env.CATALOGUE_KV.put('admin:publish:last', JSON.stringify({ kind: kind, at: at }));
    return next;
  } catch (e) { return null; }
}

async function mergedBrandLogos(env, request, memo) {
  const doc = await assetJson(env, request, '/assets/data/brand-logos.json');
  if (!doc) return env.ASSETS.fetch(request);
  const pub = await readPublished(env, memo);
  if (pub && pub.brandMarks) {
    applyBrandMarks(doc, pub.brandMarks);
    return jsonResp(doc);
  }
  return env.ASSETS.fetch(request);
}

/* العربية المخفية: مفتاح في التخزين، مش كتابة في الريبو. الإخفاء بيشيل الصف من
   الكتالوج اللي الموقع بيقراه، فصفحته بترجع مش موجودة، والرجوع بيتم بنفس الزرار
   من غير كوميت ولا ديبلوي. */
async function readHidden(env) {
  try { const d = await kvJson(env, 'hidden:v1'); return (d && d.ids) || {}; }
  catch (e) { return {}; }
}
function dropHidden(cat, ids) {
  const keys = Object.keys(ids || {});
  if (!cat || !keys.length) return cat;
  for (const b of (cat.brands || [])) {
    if (!Array.isArray(b.models)) continue;
    b.models = b.models.filter(function (m) { return !ids[m && m.id]; });
  }
  cat.brands = (cat.brands || []).filter(function (b) { return (b.models || []).length; });
  return cat;
}

/* تعديل عربية موجودة من اللوحة: اسم، عنوان، سنين، فئات. التعديل بيتحفظ في
   التخزين كفروق فوق الكتالوج (زي الإخفاء بالظبط)، فما بيكتبش في الريبو ومابيحتاجش
   ديبلوي، والرجوع عنه سطر واحد. المفتاح: handle العربية. */
async function readModelEdits(env) {
  try { const d = await kvJson(env, 'modelEdits:v1'); return (d && d.edits) || {}; }
  catch (e) { return {}; }
}
function applyModelEdits(cat, edits) {
  const keys = Object.keys(edits || {});
  if (!cat || !keys.length) return cat;
  for (const b of (cat.brands || [])) {
    for (const m of (b.models || [])) {
      const e = edits[m && m.handle];
      if (!e) continue;
      if (e.name) m.name = e.name;
      if (e.ar) m.ar = e.ar;
      if (Array.isArray(e.years) && e.years.length) m.years = e.years;
      if (Array.isArray(e.trims)) m.trims = e.trims;
    }
  }
  return cat;
}
async function readModelDeletes(env) {
  try { const d = await kvJson(env, 'modelDeletes:v1'); return (d && d.handles) || {}; }
  catch (e) { return {}; }
}
function dropModelDeletes(cat, handles) {
  const keys = Object.keys(handles || {});
  if (!cat || !keys.length) return cat;
  for (const b of (cat.brands || [])) {
    if (!Array.isArray(b.models)) continue;
    b.models = b.models.filter(function (m) { return !(m && (handles[m.handle] || handles[m.id])); });
  }
  cat.brands = (cat.brands || []).filter(function (b) { return (b.models || []).length; });
  return cat;
}
async function readBrandAdds(env) {
  try { const d = await kvJson(env, 'brandAdds:v1'); return (d && Array.isArray(d.list)) ? d.list : []; }
  catch (e) { return []; }
}
function applyBrandAdds(cat, list) {
  if (!cat || !list || !list.length) return cat;
  for (const x of list) {
    if (!x || !x.id) continue;
    if ((cat.brands || []).some(function (b) { return b.id === x.id; })) continue;
    cat.brands.push({ id: x.id, name: x.name, ar: x.ar || x.name, popular: false, models: [] });
  }
  return cat;
}

async function readBrandHides(env) {
  try { const d = await kvJson(env, 'brandHides:v1'); return (d && d.ids) || {}; }
  catch (e) { return {}; }
}
function dropBrands(cat, ids) {
  const keys = Object.keys(ids || {});
  if (!cat || !keys.length) return cat;
  cat.brands = (cat.brands || []).filter(function (b) { return !ids[b && b.id]; });
  return cat;
}

/* قسم الكهربائي بيقرا electric.models كمفاتيح «ماركة/موديل». أي مدخل جاي
   بصيغة هاندل كارت (زي اللي اتكتب غلط في كوميت efcd1ad) بيتطبّع هنا وقت
   القراءة، فالصفحة ما تفرقش معاها نسخة التخزين قديمة ولا جديدة. */
function normalizeElectricKeys(data) {
  try {
    if (!data || !data.electric || !Array.isArray(data.electric.models)) return data;
    const byHandle = new Map(), brandOfModel = new Map();
    for (const b of (data.brands || [])) {
      for (const m of (b.models || [])) {
        if (!m || !m.id) continue;
        brandOfModel.set(m.id, b.id);
        const hs = [m.handle].concat(((m.kitRows || []).map(function (r) { return r && r.handle; })));
        for (const h of hs) if (h && !byHandle.has(h)) byHandle.set(h, { b: b.id, id: m.id });
      }
    }
    const out = [];
    for (const key of data.electric.models) {
      const str = String(key == null ? '' : key);
      const parts = str.split('/');
      if (parts.length === 2 && brandOfModel.get(parts[1]) === parts[0]) { if (out.indexOf(str) < 0) out.push(str); continue; }
      const h = parts.length === 2 ? parts[1] : str;
      const hit = byHandle.get(h);
      if (hit) { const k = hit.b + '/' + hit.id; if (out.indexOf(k) < 0) out.push(k); continue; }
      if (out.indexOf(str) < 0) out.push(str);
    }
    data.electric.models = out;
    if (typeof data.electric.count === 'number') data.electric.count = out.length;
  } catch (e) {}
  return data;
}

async function mergedCatalogue(env, request, memo) {
  const data = await assetJson(env, request, '/assets/data/catalogue.json');
  stripSourceFields(data);
  /* قسم السيارات الكهربائية بقى له ملفه المستقل: electric-models.json هو
     مصدره، مش catalogue.json. تعديل عربية في الكتالوج ما بيغيّرش القسم،
     والعكس. لو الملف مش موجود، بنرجع لقايمة الكتالوج عشان الصفحة ما تقعش. */
  try {
    const ev = await assetJson(env, request, '/assets/data/electric-models.json');
    if (ev && Array.isArray(ev.models)) {
      data.electric = Object.assign({}, data.electric || {}, { models: ev.models.slice(), count: ev.models.length });
    }
  } catch (e) {}
  /* الكهربا في قسم الكهربا بس: أي موديل في قايمة القسم بيتعلّم electric،
     وبيتشال من قوايم الماركات و/screens (طلب محمود، ٢ يناير). */
  try {
    const evKeys = new Set();
    for (const k of ((data.electric && data.electric.models) || [])) {
      const str = String(k == null ? '' : k);
      const parts = str.split('/');
      evKeys.add(parts.length > 1 ? parts[1] : str);
    }
    for (const b of (data.brands || [])) {
      for (const m of (b.models || [])) if (m && m.id && evKeys.has(m.id)) m.electric = true;
    }
  } catch (e) {}
  /* محافظات الشحن المنشورة من اللوحة بتغلب اللي في الملف، والملف بيفضل زي ما هو.
     الموقع بيقرا المحافظة ككائن {ar, en}، فبنطابق الاسم المنشور مع اللي في
     الملف عشان الاسم الإنجليزي ما يضيعش، والجديد بيتحط عربي=إنجليزي. */
  try {
    const ship = await readShippingLive(env);
    if (data && ship && ship.length) {
      const known = {};
      for (const g of ((data.shipping && data.shipping.governorates) || [])) if (g && g.ar) known[g.ar] = g;
      const rows = ship.map(function (name) {
        const hit = known[name];
        return hit ? { ar: hit.ar, en: hit.en || hit.ar } : { ar: name, en: name };
      });
      data.shipping = Object.assign({}, data.shipping || {}, { governorates: rows, count: rows.length });
    }
  } catch (e) {}
  /* بوب أب الخصم المنشور. */
  try {
    const pop = await readPopupLive(env);
    if (data) data.popup = pop;
  } catch (e) {}
  /* فورم «العربية مش موجودة» المنشور. */
  try {
    const nl = await readNotListedLive(env);
    if (data) data.notlisted = nl || NL_DEFAULT;
  } catch (e) {}
  /* مناطق التركيب عند البيت: نفس الفكرة، والموقع بيقراها من هنا. */
  try {
    const areas = await readInstallLive(env);
    if (data) data.install = { areas: (areas && areas.length) ? areas : INSTALL_DEFAULT.slice() };
  } catch (e) {}
  if (!data) return env.ASSETS.fetch(request);
  let rows = [];
  try {
    const repoRows = await readRepoModels(env, request);
    rows = rows.concat(repoRows.models || []);
    const pend = await pendingRows(env, memo);
    rows = rows.concat(pend);
  } catch (e) { rows = []; }
  if (!rows.length) {
    data.adminOverlay = { count: 0, publishedAt: null };
    await applyPublished(env, data, request, memo);
    applyModelEdits(data, await readModelEdits(env));
    applyBrandAdds(data, await readBrandAdds(env));
    dropBrands(data, await readBrandHides(env));
    dropModelDeletes(data, await readModelDeletes(env));
    dropHidden(data, await readHidden(env));
    return jsonResp(normalizeElectricKeys(data));
  }
  try {
  for (const row of rows) {
    let brand = (data.brands || []).find((b) => b.id === row.brandId);
    if (!brand) {
      brand = { id: row.brandId, name: row.brandName, ar: row.brandAr || row.brandName, popular: false, models: [] };
      data.brands.push(brand);
    }
    if (!brand.models) brand.models = [];
    if (!brand.models.some((m) => m.id === row.handle)) {
      brand.models.push({
        id: row.handle,
        name: row.name,
        ar: row.ar,
        years: yearsOf(row),
        trims: Array.isArray(row.trims) ? row.trims : [],
        handle: row.handle,
        status: 'has_diagram',
        admin: true,
        addedBy: 'panel'
      });
    }
  }
  data.adminOverlay = { count: rows.length, publishedAt: null };
  } catch (e) {
    /* never let the overlay break the catalogue: fall back to the static file */
  }
  await applyPublished(env, data, request, memo);
  applyModelEdits(data, await readModelEdits(env));
  applyBrandAdds(data, await readBrandAdds(env));
  dropBrands(data, await readBrandHides(env));
  dropModelDeletes(data, await readModelDeletes(env));
  dropHidden(data, await readHidden(env));
  return jsonResp(normalizeElectricKeys(data));
}

/* اللوحة لازم تقرا نفس اللي الموقع بيقراه: الملف بعد دمج اللي اتنشر في التخزين.
   من غير كده اللوحة بتعرض نسخة الريبو والموقع بيعرض النسخة المنشورة، والاتنين بيختلفوا.
   الدمج هنا من التخزين بس: مفيش أي نداء لجيتهاب، عشان اللوحة تفضل سريعة ومستقلة عن التوكن. */
async function publishedCatalogueDoc(env, request, memo) {
  const data = (await assetJson(env, request, '/assets/data/catalogue.json')) || {};
  try { await applyPublished(env, data, request, memo); } catch (e) {}
  try { applyModelEdits(data, await readModelEdits(env)); applyBrandAdds(data, await readBrandAdds(env)); dropBrands(data, await readBrandHides(env)); dropModelDeletes(data, await readModelDeletes(env)); dropHidden(data, await readHidden(env)); } catch (e) {}
  return data;
}

/* سابقة الأعمال والتقييمات: الموقع بيقرا الملفين من غير توكن، فبنخدمهم من
   العامل لو اللوحة نشرت نسخة في التخزين، وإلا الملف زي ما هو. */
async function mergedPublished(env, request, key, memo) {
  const pub = await readPublished(env, memo);
  if (pub && pub[key]) {
    return new Response(JSON.stringify(pub[key]), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  return env.ASSETS.fetch(request);
}

async function mergedPages(env, request, memo) {
  const data = await assetJson(env, request, '/assets/data/pages-manifest.json');
  if (!data) return env.ASSETS.fetch(request);
  try {
    const repoRows = await readRepoModels(env, request);
    const pend = await pendingRows(env, memo);
    const rows = (repoRows.models || []).concat(pend);
    if (rows.length) {
      if (!Array.isArray(data.pages)) data.pages = [];
      for (const row of rows) {
        if (!row.file) continue;
        if (!data.pages.some((p) => p.handle === row.handle)) {
          data.pages.push({ handle: row.handle, pageName: row.handle, png: row.file, model: row.name, legend: 'complete', addedBy: 'panel' });
        }
      }
    }
  } catch (e) {
    /* same guard as the catalogue */
  }
  /* رسمة بإيده بتغلب الرسمة المولّدة: المانيفست بيفضل فيه الرسمة الأصلية
     (عشان نقدر نرجّعها)، والصف بيتعلّم handArt والموقع بياخد اللي رفعها. */
  try {
    const pub = await readPublished(env, memo);
    const hand = (pub && pub.hand) || {};
    for (const p of (data.pages || [])) {
      const h = hand[p.handle];
      if (!h) continue;
      if (h.art) { p.png = '/assets/img/drawings/' + h.art; p.handArt = true; }
      if (h.photo) { p.photo = h.photo; p.handPhoto = true; }
    }
  } catch (e) { /* لو التعارض ده وقع، المانيفست بيتخدم زي ما هو */ }
  return jsonResp(data);
}

/* الألوان اللي الموقع بيقراها. ملف صغير (سطر واحد) وبيتجدد كل دقيقة، عشان أي
   نشر يبان بسرعة من غير ما نكسر كاش الـCSS الأساسي. */
/* ---- محافظات الشحن -------------------------------------------------------
   القايمة اللي الموقع بيستخدمها في اختيار المحافظة وقت الحجز. الأصل بتاعها
   في assets/data/catalogue.json، والمنشور من اللوحة بيغلبها من غير ديبلوي. */
const SHIP_KEY_LIVE = 'shipping:live';
const SHIP_KEY_DRAFT = 'shipping:draft';
const SHIP_MAX = 60;
function shipClean(doc) {
  const src = (doc && typeof doc === 'object' && Array.isArray(doc.governorates)) ? doc.governorates : (Array.isArray(doc) ? doc : null);
  if (!src) return null;
  const out = [];
  const seen = {};
  for (const raw of src) {
    const v = String(raw == null ? '' : raw).trim().slice(0, 40);
    if (!v || seen[v]) continue;
    seen[v] = 1;
    out.push(v);
    if (out.length >= SHIP_MAX) break;
  }
  return out;
}
async function readShippingLive(env) { return shipClean(await kvJson(env, SHIP_KEY_LIVE)); }

/* ---- الزينة: مناسبات -----------------------------------------------------
   صاحب الموقع بيضيف مناسبة باسمها وتواريخها، والموقع بيتزين بيها في الفترة دي
   وبعدها بيرجع عادي لوحده. الزينة كلها CSS: مفيش صور ولا جافاسكريبت، ومفيش
   حاجة بتتقفل على الكلام — الغطاء pointer-events:none وشفافيته محدودة. */
const OCC_KEY_LIVE = 'occasions:live';
const OCC_KEY_DRAFT = 'occasions:draft';
const OCC_OVERLAYS = ['none', 'light', 'medium', 'strong'];
const OCC_FRAMES = ['none', 'corners', 'border'];
const OCC_MAX = 12;
const OCC_HEX = /^#[0-9a-f]{6}$/;
function occCleanItem(it) {
  if (!it || typeof it !== 'object') return null;
  const name = String(it.name || '').trim().slice(0, 40);
  if (!name) return null;
  const dateOk = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); };
  let from = dateOk(it.from) ? String(it.from) : '';
  let to = dateOk(it.to) ? String(it.to) : from;
  if (!from) return null;
  if (to < from) to = from;
  const deco = (it.deco && typeof it.deco === 'object') ? it.deco : {};
  return {
    id: String(it.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || ('o' + Math.random().toString(36).slice(2, 8)),
    name: name,
    from: from,
    to: to,
    on: it.on !== false,
    deco: {
      overlay: OCC_OVERLAYS.indexOf(String(deco.overlay || 'light')) > -1 ? String(deco.overlay || 'light') : 'light',
      frame: OCC_FRAMES.indexOf(String(deco.frame || 'corners')) > -1 ? String(deco.frame || 'corners') : 'corners',
      color: OCC_HEX.test(String(deco.color || '').toLowerCase()) ? String(deco.color).toLowerCase() : '#2fb45a'
    }
  };
}
function occClean(doc) {
  const src = (doc && typeof doc === 'object' && Array.isArray(doc.items)) ? doc.items : (Array.isArray(doc) ? doc : null);
  if (!src) return null;
  const out = [];
  for (const it of src) {
    const row = occCleanItem(it);
    if (!row) continue;
    out.push(row);
    if (out.length >= OCC_MAX) break;
  }
  return { items: out };
}
async function readOccLive(env) {
  const doc = await kvJson(env, OCC_KEY_LIVE);
  if (!doc) return null;
  return occClean(doc);
}
/* المناسبة الشغالة النهاردة (بتوقيت القاهرة). أول واحدة مطابقة بتكسب. */
function activeOccasion(doc, today) {
  if (!doc || !Array.isArray(doc.items)) return null;
  for (const it of doc.items) {
    if (!it || !it.on) continue;
    if (today >= it.from && today <= it.to) return it;
  }
  return null;
}
/* الزينة نفسها: طبقة نقش خفيفة + إطار، كلها فوق الصفحة وما بتمنعش أي كليك. */
function occasionCss(it) {
  if (!it) return '';
  const op = { light: 0.06, medium: 0.1, strong: 0.16 }[it.deco.overlay] || 0;
  const c = it.deco.color;
  const rgb = (function (hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); })(c);
  const out = ['/* زينة المناسبة: ' + it.name.replace(/\*\//g, '') + ' */'];
  out.push(':root{--occ-color:' + c + ';--occ-rgb:' + rgb + '}');
  if (op > 0) {
    out.push('body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:2;opacity:' + op +
      ';background-image:radial-gradient(circle at 12px 12px,var(--occ-color) 2px,transparent 2.5px),radial-gradient(circle at 42px 42px,var(--occ-color) 1.5px,transparent 2px);background-size:60px 60px,60px 60px}');
  }
  if (it.deco.frame === 'border') {
    out.push('body::before{content:"";position:fixed;inset:8px;pointer-events:none;z-index:3;border:2px solid var(--occ-color);border-radius:16px;opacity:.55}');
  } else if (it.deco.frame === 'corners') {
    out.push('body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:3;background:' +
      'linear-gradient(var(--occ-color),var(--occ-color)) left 10px top 10px/46px 3px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) left 10px top 10px/3px 46px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) right 10px top 10px/46px 3px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) right 10px top 10px/3px 46px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) left 10px bottom 10px/46px 3px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) left 10px bottom 10px/3px 46px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) right 10px bottom 10px/46px 3px no-repeat,' +
      'linear-gradient(var(--occ-color),var(--occ-color)) right 10px bottom 10px/3px 46px no-repeat;opacity:.7}');
  }
  return out.join('\n') + '\n';
}
async function occasionCssLive(env) {
  try {
    const doc = await readOccLive(env);
    const act = activeOccasion(doc, cairoToday());
    return act ? occasionCss(act) : '';
  } catch (e) { return ''; }
}

/* ---- بوب أب الخصم --------------------------------------------------------
   بيظهر للزائر مرة واحدة بعد ثواني، ومعه كود الخصم. بيتخزن في المتصفح إنه
   شافه، فمش بيطلعله في كل صفحة. */
const POP_KEY_LIVE = 'popup:live';
const POP_KEY_DRAFT = 'popup:draft';
const POP_PAGES = ['all', 'home', 'models'];
function popClean(doc) {
  const src = (doc && typeof doc === 'object') ? doc : {};
  const delay = Number(src.delay);
  return {
    on: !!src.on,
    title: String(src.title == null ? 'خصم على أول طلب' : src.title).trim().slice(0, 60) || 'خصم على أول طلب',
    text: String(src.text == null ? '' : src.text).trim().slice(0, 240),
    code: String(src.code == null ? '' : src.code).trim().slice(0, 24).toUpperCase(),
    delay: Number.isFinite(delay) ? Math.max(0, Math.min(60, Math.round(delay))) : 6,
    pages: POP_PAGES.indexOf(String(src.pages || 'all')) > -1 ? String(src.pages || 'all') : 'all'
  };
}
async function readPopupLive(env) {
  const doc = await kvJson(env, POP_KEY_LIVE);
  if (!doc) return null;
  return popClean(doc);
}

/* ---- فورم «العربية مش موجودة» -------------------------------------------
   الفورم اللي بيظهر للزائر لما ما يلاقيش عربيته: عنوانه وخاناته. الخانات
   بتتبعت على واتساب بالنص، فمفيش تخزين لبيانات الزوار. */
const NL_KEY_LIVE = 'notlisted:live';
const NL_KEY_DRAFT = 'notlisted:draft';
const NL_TYPES = ['text', 'tel', 'number', 'email'];
const NL_MAX = 6;
const NL_DEFAULT = {
  title: 'عربيتك مش موجودة؟ ابعتلنا الماركة والموديل والسنة ونأكدلك الكيت.',
  button: 'ابعتلنا على واتساب',
  fields: [
    { label: 'الماركة', type: 'text', required: true },
    { label: 'الموديل', type: 'text', required: true },
    { label: 'السنة', type: 'number', required: false },
    { label: 'تليفونك', type: 'tel', required: false }
  ]
};
function nlClean(doc) {
  const src = (doc && typeof doc === 'object') ? doc : {};
  const title = String(src.title == null ? NL_DEFAULT.title : src.title).trim().slice(0, 200) || NL_DEFAULT.title;
  const button = String(src.button == null ? NL_DEFAULT.button : src.button).trim().slice(0, 40) || NL_DEFAULT.button;
  const rawFields = Array.isArray(src.fields) ? src.fields : NL_DEFAULT.fields;
  const fields = [];
  for (const f of rawFields) {
    const label = String((f && f.label) || '').trim().slice(0, 30);
    if (!label) continue;
    const type = NL_TYPES.indexOf(String((f && f.type) || 'text')) > -1 ? String(f.type) : 'text';
    fields.push({ label: label, type: type, required: !!(f && f.required) });
    if (fields.length >= NL_MAX) break;
  }
  if (!fields.length) return null;
  return { title: title, button: button, fields: fields };
}
async function readNotListedLive(env) {
  const doc = await kvJson(env, NL_KEY_LIVE);
  if (!doc) return null; /* مفيش حاجة منشورة: الفورم بيرجع للافتراضي */
  return nlClean(doc);
}

/* ---- القائمة اللي فوق وروابط الفوتر --------------------------------------
   الاتنين مكتوبين في index.html. اللوحة بتحفظ نسختها في التخزين، والوركر
   بيبدّل محتواهم وقت الخدمة — الصفحة نفسها ما بتتلمسش، فمفيش ديبلوي. */
const CHROME_KEY_LIVE = 'chrome:live';
const CHROME_KEY_DRAFT = 'chrome:draft';
const CHROME_MAX = 14;
const CHROME_LISTS = ['menu', 'footShop', 'footGuide'];
function chromeLinkClean(v) {
  const label = String((v && v.label) || '').trim().slice(0, 40);
  let href = String((v && v.href) || '').trim().slice(0, 200);
  if (!label || !href) return null;
  if (!/^(\/|#|https?:\/\/)/.test(href)) return null;
  return { label: label, href: href };
}
function chromeClean(doc) {
  const src = (doc && typeof doc === 'object') ? doc : null;
  if (!src) return null;
  const out = {};
  for (const k of CHROME_LISTS) {
    const arr = Array.isArray(src[k]) ? src[k] : null;
    if (!arr) { out[k] = null; continue; }
    const list = [];
    for (const item of arr) {
      const row = chromeLinkClean(item);
      if (!row) continue;
      list.push(row);
      if (list.length >= CHROME_MAX) break;
    }
    out[k] = list;
  }
  return out;
}
async function readChromeLive(env) { return chromeClean(await kvJson(env, CHROME_KEY_LIVE)); }
/* القايمة الحالية اللي في الصفحة — عشان شاشة اللوحة تفتح على اللي على الموقع
   مش على خانة فاضية. بتتقري من index.html وقت الطلب. */
async function chromeDefaults(env, request) {
  const out = { menu: [], footShop: [], footGuide: [] };
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const html = await res.text();
    function links(block) {
      const list = [];
      const re = /<a\s+([^>]*)>([\s\S]*?)<\/a>/g;
      let m;
      while ((m = re.exec(block))) {
        const href = /href="([^"]*)"/.exec(m[1]);
        const text = m[2].replace(/<[^>]*>/g, '').trim();
        if (!href || !text) continue;
        list.push({ label: text.slice(0, 40), href: href[1].slice(0, 200) });
      }
      return list;
    }
    const nav = /<nav class="nav" aria-label="التنقل">([\s\S]*?)<\/nav>/.exec(html);
    if (nav) out.menu = links(nav[1]).slice(0, CHROME_MAX);
    const shop = /<nav class="foot-col" aria-label="تسوّق">[\s\S]*?<\/h3>([\s\S]*?)<\/nav>/.exec(html);
    if (shop) out.footShop = links(shop[1]).slice(0, CHROME_MAX);
    const guide = /<nav class="foot-col" aria-label="دليل الحماية">[\s\S]*?<\/h3>([\s\S]*?)<\/nav>/.exec(html);
    if (guide) out.footGuide = links(guide[1]).slice(0, CHROME_MAX);
  } catch (e) { /* من غير الملف: قوايم فاضية والشاشة بتقول كده */ }
  return out;
}
function chromeLinksHtml(list) {
  return list.map(function (it) {
    const lab = String(it.label).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const href = String(it.href).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    return '<a href="' + href + '">' + lab + '</a>';
  }).join('');
}
/* بيبدّل محتوى القائمة (الديسكتوب والموبايل) وقوائم الفوتر. أي قايمة فاضية أو
   ناقصة بتسيب الصفحة زي ما هي — يعني ما فيش خطر إن القائمة تختفي. */
/* ضمانات القائمة (طلب محمود، ٢ يناير): التلات أقسام لازم يبقوا في المنيو
   بأسمائهم، وأي تعديل من اللوحة ما يشيلهمش. الباقي بيفضل زي ما اللوحة كتبته. */
const NAV_REQUIRED = [
  { href: '/models', label: 'العربيات' },
  { href: '/electric', label: 'العربيات الكهربائية' },
  { href: '/screens', label: 'الشاشات والعدادات' }
];
function ensureNav(html) {
  try {
    const fix = function (inner) {
      let out = inner;
      for (const it of NAV_REQUIRED) {
        const re = new RegExp('<a href="' + it.href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*>[\\s\\S]*?</a>');
        if (re.test(out)) {
          out = out.replace(re, '<a href="' + it.href + '">' + it.label + '</a>');
        } else {
          /* مش موجود: بيتحط بعد /models أو بعد الرئيسية */
          const anchorRe = /<a href="\/models"[^>]*>[\s\S]*?<\/a>/;
          if (anchorRe.test(out)) out = out.replace(anchorRe, function (m) { return m + '<a href="' + it.href + '">' + it.label + '</a>'; });
          else out = '<a href="' + it.href + '">' + it.label + '</a>' + out;
        }
      }
      return out;
    };
    html = html.replace(/(<nav class="nav" aria-label="التنقل">)([\s\S]*?)(<\/nav>)/, function (m, a, inner, c) { return a + fix(inner) + c; });
    html = html.replace(/(<nav class="nav-panel-in" aria-label="التنقل">)([\s\S]*?)(<\/nav>)/, function (m, a, inner, c) { return a + fix(inner) + c; });
    return html;
  } catch (e) { return html; }
}
function withChrome(html, doc) {
  if (!doc || typeof html !== 'string') return html;
  try {
    if (Array.isArray(doc.menu) && doc.menu.length) {
      const inner = chromeLinksHtml(doc.menu);
      html = html.replace(/(<nav class="nav" aria-label="التنقل">)[\s\S]*?(<\/nav>)/, '$1' + inner + '$2');
      html = html.replace(/(<nav class="nav-panel-in" aria-label="التنقل">)[\s\S]*?(<\/nav>)/, '$1' + inner + '$2');
    }
    if (Array.isArray(doc.footShop) && doc.footShop.length) {
      html = html.replace(/(<nav class="foot-col" aria-label="تسوّق">\s*<h3[^>]*>[\s\S]*?<\/h3>)[\s\S]*?(<\/nav>)/, '$1' + chromeLinksHtml(doc.footShop) + '$2');
    }
    if (Array.isArray(doc.footGuide) && doc.footGuide.length) {
      html = html.replace(/(<nav class="foot-col" aria-label="دليل الحماية">\s*<h3[^>]*>[\s\S]*?<\/h3>)[\s\S]*?(<\/nav>)/, '$1' + chromeLinksHtml(doc.footGuide) + '$2');
    }
  } catch (e) { return ensureNav(html); }
  return ensureNav(html);
}

async function withChromeFor(env, html) {
  try { return withChrome(html, await readChromeLive(env)); } catch (e) { return html; }
}

/* ---- مناطق التركيب عند البيت ---------------------------------------------
   المحافظات اللي بنركّب فيها عند العميل. اختيار التركيب في فورم الحجز بيتضيّق
   عليها، وأي محافظة برّاها بتختفي من التركيب وبتفضل في الشحن. */
const INSTALL_KEY_LIVE = 'install:live';
const INSTALL_KEY_DRAFT = 'install:draft';
const INSTALL_DEFAULT = ['القاهرة', 'الجيزة'];
const INSTALL_MAX = 30;
function installClean(doc) {
  const src = (doc && typeof doc === 'object' && Array.isArray(doc.areas)) ? doc.areas : (Array.isArray(doc) ? doc : null);
  if (!src) return null;
  const out = [];
  const seen = {};
  for (const raw of src) {
    const v = String(raw == null ? '' : raw).trim().slice(0, 40);
    if (!v || seen[v]) continue;
    seen[v] = 1;
    out.push(v);
    if (out.length >= INSTALL_MAX) break;
  }
  return out;
}
async function readInstallLive(env) { return installClean(await kvJson(env, INSTALL_KEY_LIVE)); }

/* ---- شكل الموقع: المسافات والاستدارة وحجم الكارت والظل ---------------------
   كل القيم اختيارية، والفاضي معناه «زي ما هو». لو ما اتلمستش، /theme.css ما
   بيطلّعش ولا سطر زيادة والموقع بيفضل بالظبط زي ما هو. */
const SHAPE_KEY_LIVE = 'shape:live';
const SHAPE_KEY_DRAFT = 'shape:draft';
const SHAPE_RANGES = { secGap: [0, 160], cardRadius: [0, 40], cardPad: [0, 40] };
/* أحجام الخط التسعة: t = على الكمبيوتر، m = على الموبايل. نفس أسماء التوكنز
   اللي التصميم بيستخدمها (--t1..--t9). */
for (let _i = 1; _i <= 9; _i++) { SHAPE_RANGES['t' + _i] = [8, 48]; SHAPE_RANGES['m' + _i] = [8, 48]; }
const SHAPE_SIZE_LABELS = ['أصغر نص', 'نص صغير', 'النص العادي', 'نص أكبر', 'عنوان صغير', 'عنوان', 'عنوان كبير', 'عنوان أكبر', 'أكبر عنوان'];
const SHAPE_SHADOWS = {
  none: 'none',
  soft: '0 1px 2px rgba(11,15,12,.06)',
  strong: '0 10px 28px rgba(11,15,12,.14)'
};
const SHAPE_CHOICES = ['auto', 'none', 'soft', 'strong'];
/* أي رقم جاي من اللوحة بيتقصّ على المدى المسموح، وأي قيمة مش رقم بترجع null
   (يعني «زي ما هو»). مفيش قيمة من اللوحة بتوصل للـCSS من غير ما تعدّي هنا. */
function shapeClean(doc) {
  const src = (doc && typeof doc === 'object' && doc.shape && typeof doc.shape === 'object') ? doc.shape : (doc || {});
  const out = {};
  for (const k of Object.keys(SHAPE_RANGES)) {
    const raw = src[k];
    const n = Number(raw);
    if (raw === null || raw === undefined || raw === '' || !Number.isFinite(n)) { out[k] = null; continue; }
    out[k] = Math.max(SHAPE_RANGES[k][0], Math.min(SHAPE_RANGES[k][1], Math.round(n)));
  }
  out.shadow = SHAPE_CHOICES.indexOf(String(src.shadow || 'auto')) > -1 ? String(src.shadow || 'auto') : 'auto';
  return out;
}
async function readShapeLive(env) { return shapeClean(await kvJson(env, SHAPE_KEY_LIVE)); }
function shapeCss(shape) {
  const s = shapeClean(shape);
  const cards = '.model-card,.cat-tile,.isr-card,.feat-card,[class$="-card"]';
  const rules = [];
  if (s.secGap !== null) rules.push('main > section + section{margin-top:' + s.secGap + 'px}');
  if (s.cardRadius !== null) rules.push(cards + '{border-radius:' + s.cardRadius + 'px}');
  if (s.cardPad !== null) rules.push(cards + '{padding:' + s.cardPad + 'px}');
  if (s.shadow !== 'auto') rules.push(cards + '{box-shadow:' + (SHAPE_SHADOWS[s.shadow] || 'none') + '}');
  /* أحجام الخط: الكمبيوتر في :root، والموبايل في ميديا كويري، وكل مقاس بيتحط
     لوحده — اللي ما اتغيّرش ما بيتكتبش أصلاً. */
  const desk = [], mob = [];
  for (let i = 1; i <= 9; i++) {
    if (s['t' + i] !== null && s['t' + i] !== undefined) desk.push('--t' + i + ':' + s['t' + i] + 'px');
    if (s['m' + i] !== null && s['m' + i] !== undefined) mob.push('--t' + i + ':' + s['m' + i] + 'px');
  }
  if (desk.length) rules.unshift(':root{' + desk.join(';') + '}');
  if (mob.length) rules.push('@media (max-width:760px){:root{' + mob.join(';') + '}}');
  return rules.length ? '/* شكل الموقع — من اللوحة */\n' + rules.join('\n') + '\n' : '';
}

/* تباين النصوص: القواعد دي بتتأكد إن أي كلام على سطح غامق يبان فاتح، وأي
   كلام على سطح فاتح يبان غامق. اتقاست على الصفحات كلها (١٤٤٠ و٣٩٠). */
const CONTRAST_CSS = [
  '/* صفحة الحجز: العنوان والشرح على خلفية فاتحة، فالكلام غامق */',
  '.bookwrap h1,.bookwrap h2,.bookwrap h3{color:var(--text,#0b0f0c)}',
  '.bookwrap p,.bookwrap .muted{color:var(--muted,#5a635d)}',
  '/* كروت الأقسام الغامقة: السطر اللاتيني الصغير كان رمادي على غامق */',
  '.cat-tile .cat-lat,.cat-tile .muted{color:#c9d8cf}',
  '/* السطر اللاتيني تحت أي كارت غامق */',
  '.feat-card .cat-lat,.isr-card .cat-lat,.model-card .cat-lat{color:#c9d8cf}',
  '/* بلوك «عربيتك مش موجودة»: كان شفاف فوق صورة، فالكلام كان بيضيع */',
  '.nudge{background:var(--panel,#fff)}',
  '.nudge p,.nudge .muted{color:var(--text,#0b0f0c)}',
  '.nudge a,.nudge a span,.nudge a svg{color:var(--green-deep,#0b7a37);fill:currentColor}',
  '/* صفحة سابقة الأعمال: سطح فاتح، وعنوانها غامق زي باقي الصفحات */',
  '.page-work{background:var(--bg,#fafaf8);border-radius:18px;padding-top:18px}',
  '.page-work .page-head h1,.page-work .page-head h2{color:var(--text,#0b0f0c)}',
  '.page-work .page-head .sub,.page-work .page-head p{color:var(--muted,#5a635d)}'
].join('\n') + '\n';

async function themeStyles(env, request) {
  const { theme } = await effectiveTheme(env, request);
  let extra = '';
  try { extra = shapeCss(await readShapeLive(env)); } catch (e) { extra = ''; }
  let occ = '';
  try { occ = await occasionCssLive(env); } catch (e) { occ = ''; }
  return new Response(themeCss(theme) + extra + CONTRAST_CSS + occ, {
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=60',
      'access-control-allow-origin': '*'
    }
  });
}

/* ---- عدّاد فتح صفحات العربيات -------------------------------------------
   مسار عام بالضرورة (الزائر هو اللي بينده)، فبيتنفذ عليه:
   - POST بس، وbody صغير، ومفاتيح متحققة الشكل (حروف وأرقام وشرطة، بأطوال محددة)
   - سقف لكل IP في الساعة، في الذاكرة
   - الكتابة الوحيدة اللي يقدر يعملها هي زيادة عدّاد في جدول واحد
   مفيش أي حاجة عن الزائر بتتخزن. */
const VIEW_LIMIT = 60;
const VIEW_WINDOW = 60 * 60 * 1000;
const viewHits = new Map();

function viewAllowed(ip) {
  const now = Date.now();
  const rec = viewHits.get(ip);
  if (!rec || now - rec.at > VIEW_WINDOW) {
    viewHits.set(ip, { n: 1, at: now });
    if (viewHits.size > 2000) viewHits.clear();
    return true;
  }
  if (rec.n >= VIEW_LIMIT) return false;
  rec.n += 1;
  return true;
}

/* تصنيف مصدر الزيارة، على قاعدته هو: يا معروف (مُحيل أو لينك متوسّم)، يا واتساب.
   الهوست بس اللي بيتخزن، مفيش مسار ولا كويري، والتاجات مقصوصة. */
function sourceOf(j, selfUrl) {
  const out = { bucket: 'whatsapp', host: '', us: '', um: '', uc: '' };
  try {
    const tag = function (v) { return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40); };
    out.us = tag(j.us); out.um = tag(j.um); out.uc = tag(j.uc);
    let host = '';
    try {
      if (j.r) host = String(new URL(String(j.r)).hostname).toLowerCase().replace(/^www\./, '');
    } catch (e) { host = ''; }
    if (!/^[a-z0-9.-]{1,80}$/.test(host)) host = '';
    try { if (host && selfUrl && host === new URL(selfUrl).hostname.toLowerCase()) host = ''; } catch (e) {}
    out.host = host;
    /* قاعدته هو: اللي مجاش من فيسبوك/جوجل/إعلان يبقى واتساب. مفيش خانة
       «مباشر» على الكارت، فاللي مفيش له مُحيل ولا تاج بيتحسب واتساب. */
    if (out.us === 'whatsapp') out.bucket = 'whatsapp';
    else if (out.us || host) out.bucket = 'tagged';
    else out.bucket = 'whatsapp';
  } catch (e) { /* أي فشل = واتساب (الباقي)، مش رقم مخترع */ }
  return out;
}

async function recordView(request, env, ctx) {
  if (!env.VIEWS) return new Response(null, { status: 204 });
  if (!viewAllowed(clientIp(request))) return new Response(null, { status: 429 });
  let body = '';
  try { body = await request.text(); } catch (e) { return new Response(null, { status: 400 }); }
  if (!body || body.length > 300) return new Response(null, { status: 400 });
  let j = {};
  try { j = JSON.parse(body); } catch (e) { return new Response(null, { status: 400 }); }
  const b = String(j.b || '').toLowerCase();
  const m = String(j.m || '').toLowerCase();
  if (!/^[a-z0-9-]{1,64}$/.test(b) || !/^[a-z0-9-]{1,80}$/.test(m)) return new Response(null, { status: 400 });
  /* المصدر: هوست المُحيل بس — المسار والكويري بيتشالوا، لأن لينك مُحيل ممكن
     يشيل كلام بحث حد تاني. التاجات زي ما هي، مقصوصة. مفيش تصنيف مخترع:
     اللي مفيهوش مُحيل ولا تاج اسمه «مباشر». */
  const src = sourceOf(j, request.url);
  const d = new Date().toISOString().slice(0, 10);
  const call = env.VIEWS.get(env.VIEWS.idFromName('v1'))
    .fetch('https://views/hit?d=' + d + '&b=' + encodeURIComponent(b) + '&m=' + encodeURIComponent(m)
      + '&s=' + encodeURIComponent(src.bucket) + '&r=' + encodeURIComponent(src.host)
      + '&us=' + encodeURIComponent(src.us) + '&um=' + encodeURIComponent(src.um) + '&uc=' + encodeURIComponent(src.uc), { method: 'POST' })
    .catch(function () {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(call);
  else await call;
  return new Response(null, { status: 204 });
}

/* ---------------- الصفحة الرئيسية من قايمة ----------------
   كل قسم في الرئيسية ليه وصف في التخزين: نصه بالعربي والإنجليزي، ترتيبه، وهل ظاهر.
   لحد دلوقتي قسم واحد بس (الماتريال) هو اللي على القايمة، والباقي زي ما هو في الملف.
   القاعدة اللي بتحمي الموقع: لو القايمة فيها أي حاجة غلط، الصفحة بتتخدم من آخر نسخة
   ناجحة اتخزنت وقت النشر. لو مفيش ولا نسخة، الملف اللي في الريبو زي ما هو.
   وكل مرة الفالباك بيشتغل بتتكتب سطر في السجل، عشان محدش يكتشف بعد أسبوع إن الموقع
   بيخدم صفحة قديمة. */

const HOME_KEY = 'home:v1';
const HOME_LASTGOOD = 'home:lastgood';
const HOME_LOG = 'home:fallback:log';

function homeField(f, what) {
  if (!f || typeof f !== 'object') throw new Error('الحقل مش موجود: ' + what);
  const ar = String(f.ar == null ? '' : f.ar).trim();
  const en = String(f.en == null ? '' : f.en).trim();
  if (!ar) throw new Error('نص عربي فاضي: ' + what);
  return { ar: ar, en: en || ar };
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* الأقسام اللي بقت على القايمة. كل واحد بيرسم نفسه من حقوله، ومفيش قسم بيلمس قسم تاني. */
const HOME_KINDS = {
  material: function (sec) {
    const f = sec.fields || {};
    const h2 = homeField(f.h2, 'material.h2');
    const p = homeField(f.p, 'material.p');
    const more = homeField(f.more, 'material.more');
    return '<section class="section alt" id="material">\n'
      + '      <div class="wrap">\n'
      + '        <header class="sec-head">\n'
      /* النص المنشور بيطلع من غير data-i18n: القاموس بيكتب فوق أي عنصر عليه المفتاح ده،
         وإحنا عايزين اللي صاحب الموقع كتبه هو اللي يبان. */
      + '          <h2>' + esc(h2.ar) + '</h2>\n'
      + '          <p>' + esc(p.ar) + '</p>\n'
      + '        </header>\n'
      + '        <div class="spec-teaser" id="specTeaser"></div>\n'
      + '        <a class="btn btn-ghost btn-sm spec-more" href="#/material">' + esc(more.ar) + '</a>\n'
      + '      </div>\n'
      + '    </section>';
  }
};

/* بياخد ملف الصفحة ويرجع نسخة الأقسام اللي على القايمة متغيرة، والباقي زي ما هو بالحرف. */
function renderHomeFromList(base, doc) {
  if (!doc || typeof doc !== 'object') throw new Error('القايمة مش مقروءة');
  const sections = doc.sections;
  if (!sections || typeof sections !== 'object') throw new Error('القايمة مفيهاش أقسام');
  let out = base;
  const ids = Object.keys(sections);
  for (const id of ids) {
    const sec = sections[id];
    if (!sec || typeof sec !== 'object') throw new Error('قسم مش مقروء: ' + id);
    const kind = String(sec.kind || id);
    const fn = HOME_KINDS[kind];
    if (!fn) throw new Error('نوع قسم مش معروف: ' + kind);
    const re = new RegExp('<section[^>]*id="' + id + '"[^>]*>[\\s\\S]*?</section>');
    if (!re.test(out)) throw new Error('القسم مش موجود في الصفحة: ' + id);
    const html = fn(sec);
    out = out.replace(re, function () { return html; });
  }
  return out;
}

async function logHomeFallback(env, reason, served, path) {
  if (!env.CATALOGUE_KV) return;
  try {
    const cur = (await kvJson(env, HOME_LOG)) || { events: [] };
    const events = Array.isArray(cur.events) ? cur.events : [];
    events.unshift({ at: new Date().toISOString(), path: String(path || '/'), reason: String(reason).slice(0, 300), served: served });
    await env.CATALOGUE_KV.put(HOME_LOG, JSON.stringify({ events: events.slice(0, 50) }));
  } catch (e) { /* السجل ما يصحش يوقف الصفحة */ }
}

/* بيانات المحل للبحث: بلوك مخفي في الهيد، بيقول لجوجل إن الموقع ده نشاط
   حقيقي بعنوان وتليفون ومناطق خدمة، مش مجرد صفحات. كل قيمة هنا من الموقع
   نفسه: الاسم والتليفون من الفوتر، والمناطق من قايمة الشحن اللي الموقع
   بيشحن لها فعلاً. مفيش عنوان شوارع - صاحب الموقع بيحط لينك لوكيشن، ومش
   من حقنا نخترع عنوان.
   الصفحة ما بتتغيرش في الشكل: البلوك مش بيتعرض، وبيتحط قبل </head> بس. */
const LOCAL_MAPS = [
  'https://maps.app.goo.gl/cB9MSa1fbri3VKgs5',
  'https://maps.app.goo.gl/VArQ5N6K9LjPkQBj7'
];
const LOCAL_SOCIAL = [
  'https://www.facebook.com/p/InShield-61587529083093/',
  'https://www.instagram.com/inshield_auto/',
  'https://www.tiktok.com/@inshield3'
];
/* نفس shipping.governorates في assets/data/catalogue.json (٢٧ محافظة) */
const LOCAL_AREAS = ['القاهرة', 'الجيزة', 'القليوبية', 'الإسكندرية', 'البحيرة', 'مطروح',
  'الغربية', 'المنوفية', 'الدقهلية', 'كفر الشيخ', 'الشرقية', 'دمياط', 'بورسعيد',
  'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا',
  'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد'];
function localBusinessTag() {
  const areas = [{ '@type': 'Country', name: 'مصر' }];
  LOCAL_AREAS.forEach(function (a) {
    areas.push({ '@type': a === 'القاهرة' ? 'City' : 'AdministrativeArea', name: a });
  });
  const ld = {
    '@context': 'https://schema.org',
    '@type': ['AutoRepair', 'LocalBusiness'],
    '@id': SITE_ORIGIN + '/#localbusiness',
    name: 'إن شيلد InShield',
    alternateName: ['InShield', 'انشيلد'],
    url: SITE_ORIGIN + '/',
    telephone: '+201147020100',
    logo: SITE_ORIGIN + '/assets/img/logo.webp',
    image: SITE_ORIGIN + '/assets/img/logo-head.png',
    description: 'فيلم TPU شفاف مقصوص على مقاس عربيتك بالظبط.',
    address: { '@type': 'PostalAddress', addressCountry: 'EG', addressLocality: 'القاهرة' },
    areaServed: areas,
    hasMap: LOCAL_MAPS[0],
    sameAs: LOCAL_MAPS.concat(LOCAL_SOCIAL),
    currenciesAccepted: 'EGP'
  };
  return '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
}
function withLocalBusiness(html) {
  if (!html || html.indexOf('#localbusiness') > -1) return html;
  return html.replace('</head>', function () { return localBusinessTag() + '\n</head>'; });
}

/* اسم الموقع في نتايج جوجل: جوجل بياخده من WebSite schema على الرئيسية،
   وبدونها بياخد اسم الدومين المشترك (workers.dev -> Cloudflare).
   إضافة بس: بلوك واحد قبل </head> في الرئيسية، مش بيلمس أي حاجة تانية. */
const SITE_ORIGIN = 'https://inshieldprotection.com';
/* صورة الصفحة الأساسية: صالون عربية حقيقية (مش اللوجو) — جوجل بياخد منها
   الصورة اللي بيعرضها مع نتيجة البحث. */
const HOME_IMAGE = SITE_ORIGIN + '/assets/img/og/inshield-logo.jpg';
const HOME_TITLE = 'إن شيلد InShield | حماية سيارات بفيلم TPU';
const HOME_DESC = 'حماية داخلية للسيارات بفيلم TPU مقصوص على المقاس: الشاشة والعدادات والبيانو بلاك، بضمان 5 سنين. اختار موديلك والسنة وشوف الكيت.';

/* بيانات الصفحة الرئيسية: WebPage بصورة أساسية صريحة. بتتحقن على الرئيسية
   بس — لو دخلت الـshell هتظهر على كل صفحة وتبقى صورة الرئيسية هي صورة
   صفحة الخصوصية كمان. */
function withHomeSchema(html) {
  if (!html || html.indexOf('"primaryImageOfPage"') > -1) return html;
  const img = {
    '@type': 'ImageObject',
    url: HOME_IMAGE,
    contentUrl: HOME_IMAGE,
    width: 1536,
    height: 1024,
    caption: 'InShield — Invisible Protection. Lasting Luxury.'
  };
  const block = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': SITE_ORIGIN + '/#webpage',
    url: SITE_ORIGIN + '/',
    name: HOME_TITLE,
    description: HOME_DESC,
    inLanguage: 'ar',
    primaryImageOfPage: img,
    image: img,
    isPartOf: { '@type': 'WebSite', name: 'InShield', url: SITE_ORIGIN + '/' }
  }).replace(/</g, '\\u003c') + '</script>';
  return html.replace('</head>', () => block + '\n</head>');
}

function withSiteName(html) {
  if (!html) return html;
  html = withLocalBusiness(html);
  if (html.indexOf('"@type":"WebSite"') > -1) return html;
  const block = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'InShield',
    alternateName: ['إن شيلد', 'انشيلد', 'Inshield protection'],
    url: SITE_ORIGIN + '/',
    sameAs: [
      'https://www.facebook.com/p/InShield-61587529083093/',
      'https://www.instagram.com/inshield_auto/',
      'https://www.tiktok.com/@inshield3'
    ]
  }).replace(/</g, '\\u003c') + '</script>';
  return html.replace('</head>', () => block + '\n</head>');
}

/* تعديلات السيو من اللوحة للصفحات الثابتة (الرئيسية وكروت المشاركة).
   الصفحات دي مش بتعدي على injectHead، فالعنوان والوصف اللي بيتكتبوا في شاشة
   السيو كانوا بيتحفظوا وما بيتطبقوش على الرئيسية — واللوحة تقول إنهم اتنشروا. */
async function withSeoStatic(env, request, res) {
  try {
    if (!res || res.status !== 200) return res;
    if (String(res.headers.get('content-type') || '').indexOf('text/html') < 0) return res;
    const path = new URL(request.url).pathname;
    const doc = await seoRead(env);
    const o = doc && doc.pages && doc.pages[path];
    if (!o || (!o.title && !o.desc && !o.keywords)) return res;
    const html = await res.text();
    const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let out = html;
    if (o.title) {
      out = out.replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(o.title) + '</title>');
      out = out.replace(/<meta property="og:title" content="[\s\S]*?">/, '<meta property="og:title" content="' + esc(o.title) + '">');
      out = out.replace(/<meta name="twitter:title" content="[\s\S]*?">/, '<meta name="twitter:title" content="' + esc(o.title) + '">');
    }
    if (o.desc) {
      out = out.replace(/<meta name="description" content="[\s\S]*?">/, '<meta name="description" content="' + esc(o.desc) + '">');
      out = out.replace(/<meta property="og:description" content="[\s\S]*?">/, '<meta property="og:description" content="' + esc(o.desc) + '">');
      out = out.replace(/<meta name="twitter:description" content="[\s\S]*?">/, '<meta name="twitter:description" content="' + esc(o.desc) + '">');
    }
    if (o.keywords) out = out.replace(/<meta name="keywords" content="[\s\S]*?">/, '<meta name="keywords" content="' + esc(o.keywords) + '">');
    if (out === html) return res;
    const h = new Headers(res.headers);
    h.delete('content-length');
    h.delete('content-encoding');
    return new Response(out, { status: res.status, headers: h });
  } catch (e) { return res; }
}

async function homePage(env, request, path, memo) {
  BANNER_DOC = await readBanners(env);
  try { BA_DOC = await readBeforeAfter(env); } catch (e) { BA_DOC = null; }
  SECTION_DOC = await readSections(env);
  try { CHROME_DOC = await readChromeLive(env); } catch (e) { CHROME_DOC = null; }
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
  const base = await assetRes.text();
  /* بنقرا النص الخام مش kvJson: لازم نفرّق بين «مفيش قايمة» و«قايمة مش مقروءة»،
     الأولى معناها الموقع زي ما هو، والتانية معناها الفالباك. */
  /* قراءة التخزين هنا مش جوّه try عن قصد قبل كده: لو حد القراءات اليومي خلص،
     القراءة بترمي، والصفحة كانت بترجع «Server error». دلوقتي بتقع على الملف. */
  let raw = null;
  try { raw = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get(HOME_KEY, { cacheTtl: KV_TTL }) : null; } catch (e) { raw = null; }
  let html = null, reason = null;
  try {
    if (raw) {
      let doc = null;
      try { doc = JSON.parse(raw); } catch (e) { throw new Error('القايمة مش مقروءة'); }
      html = (doc && doc.sections && Object.keys(doc.sections).length) ? renderHomeFromList(base, doc) : base;
    } else {
      html = base;
    }
    /* السلايدر كمان بيتجاب من اللي اتنشر: الصور والكلام اللي فوقها.
       من غير كده تغيير شريحة كان محتاج كوميت وديبلوي، والتوكن هو اللي بيقف. */
    const pub = await readPublished(env, memo);
    if (pub && Array.isArray(pub.slides) && pub.slides.length) {
      const next = replaceSlider(html, await readShippedSlides(env, request));
      if (next === null) throw new Error('مش لاقي قسم السلايدر في الصفحة');
      html = next;
    }
    /* الأسئلة الشائعة كمان: المنشور من اللوحة، وإلا الملف. نفس مسار السلايدر. */
    let faqItems = null;
    if (pub && Array.isArray(pub.faq) && pub.faq.length) {
      const vf = validateFaq(pub.faq);
      if (!vf.ok) throw new Error('أسئلة مش مظبوطة: ' + vf.error);
      faqItems = vf.items;
    } else {
      faqItems = await readShippedFaq(env, request);
    }
    if (faqItems && faqItems.length) {
      const nextFaq = replaceFaq(html, faqItems);
      if (nextFaq === null) throw new Error('مش لاقي قسم الأسئلة في الصفحة');
      html = nextFaq;
    }
    /* الأقسام في الرد نفسه: الأكثر مبيعاً، الأقسام، الماركات، سابقة الأعمال،
       والقطع. من غيرها الصفحة بتوصل فاضية لحد ما الكتالوج (٩٠٠ ك.ب) يوصل في
       المتصفح، وده اللي العميل شافه صفحة بيضا. لو حاجة فشلت هنا الصفحة تفضل
       زي ما هي والجافاسكريبت بيرسمها، فمفيش صفحة بتقف. */
    try {
      const cat = await assetJson(env, request, '/assets/data/catalogue.json');
      if (cat && cat.brands && cat.brands.length) {
        /* اللي اتنشر من اللوحة لازم يبان في الرد نفسه كمان، وإلا الرئيسية
           بتوصل بأسماء وترتيب الريبو والجافاسكريبت بيغيّرها بعدين. */
        const pubHome = await readPublished(env, memo);
        if (pubHome && pubHome.brands) applyBrands(cat, pubHome.brands);
        const gal = await assetJson(env, request, '/assets/data/gallery.json');
        const logoDoc = await assetJson(env, request, '/assets/data/brand-logos.json');
        if (pubHome && pubHome.brandMarks && logoDoc) applyBrandMarks(logoDoc, pubHome.brandMarks);
        html = fillHome(html, homeBlocks({
          cat,
          cards: await cardSet(env, request, memo),
          gallery: (gal && gal.items) || [],
          logos: (logoDoc && logoDoc.brands) || {},
          en: wantsEn(request)
        }));
      }
    } catch (e) { /* الأقسام مش سبب يوقف الرئيسية */ }
  } catch (e) {
    reason = String((e && e.message) || e);
    html = null;
  }
  const rmap = await routeMapTagFor(env, request, memo);
  const withMap = (doc) => (rmap && doc.indexOf('id="route-map"') < 0) ? doc.replace('</body>', rmap + '\n</body>') : doc;
  if (html) {
    return new Response(withChrome(withMap(withHomeSchema(withSiteName(injectBanners(injectSectionNav(html, SECTION_DOC, wantsEn(request)), path)))), CHROME_DOC), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cacheControlFor(path, '') } });
  }
  let last = null;
  try { last = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get(HOME_LASTGOOD) : null; } catch (e) { last = null; }
  const served = last ? 'last-good' : 'file';
  await logHomeFallback(env, reason || 'render failed', served, path);
  return new Response(withChrome(withMap(withHomeSchema(withSiteName(injectBanners(injectSectionNav(last || base, SECTION_DOC, wantsEn(request)), path)))), CHROME_DOC), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-inshield-fallback': served }
  });
}

/* لوجو الموقع: صاحب الموقع يرفع لوجو من اللوحة، والملف بيتخدم مكان اللوجو
   الأصلي على نفس مساره — فالهيدر والفوتر وصفحة العربية والمعاينات كلهم
   بياخدوا اللوجو الجديد من غير أي لمس للـHTML أو للرندر. */
const LOGO_PATHS = ['/assets/img/logo.webp', '/assets/img/logo-head.png', '/assets/img/logo-lock.png', '/assets/img/logo-lockup.png'];
async function logoOverride(env) {
  try {
    const doc = await kvJson(env, 'branding:v1');
    const f = doc && doc.logo;
    if (!f) return null;
    const buf = await env.CATALOGUE_KV.get('img:' + f, 'arrayBuffer');
    if (!buf || !buf.byteLength) return null;
    const ext = String(f).split('.').pop().toLowerCase();
    const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : 'image/jpeg';
    return new Response(buf, { headers: { 'content-type': type, 'cache-control': 'public, max-age=0, must-revalidate', 'x-logo': 'custom' } });
  } catch (e) { return null; }
}

async function serveKit(env, request, path) {
  /* المفتاح في التخزين هو اسم الملف بس، والمسار ممكن يكون صفحات أو صور صالون. */
  const file = decodeURIComponent(String(path).split('/').pop() || '');
  /* فيديوهات مرفوعة من اللوحة: في R2 (مش KV) لأن حجمها أكبر من سقف KV.
     بنقرا بالـRange عشان السحب والتنقّل في الفيديو يشتغل على سفاري. */
  if (env.MEDIA && /^v-/.test(file)) {
    const key = 'media/' + file;
    const rng = request.headers.get('range');
    try {
      const obj = rng ? await env.MEDIA.get(key, { range: request.headers }) : await env.MEDIA.get(key);
      if (!obj) return new Response('not found', { status: 404 });
      const ext = (file.split('.').pop() || '').toLowerCase();
      const type = ext === 'mp4' ? 'video/mp4' : ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'application/octet-stream';
      const h = { 'content-type': type, 'cache-control': 'public, max-age=86400', 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' };
      if (rng && obj.range) {
        const off = obj.range.offset || 0;
        const len = obj.range.length != null ? obj.range.length : (obj.size - off);
        h['content-range'] = 'bytes ' + off + '-' + (off + len - 1) + '/' + obj.size;
        h['content-length'] = String(len);
        return new Response(obj.body, { status: 206, headers: h });
      }
      if (obj.size != null) h['content-length'] = String(obj.size);
      return new Response(obj.body, { status: 200, headers: h });
    } catch (e) {
      return new Response('media error', { status: 502 });
    }
  }
  /* لو التخزين رفض القراءة، الملف اللي في الريبو هو اللي بيتخدم — مش 500. */
  let hit = null;
  try { hit = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('img:' + file, 'arrayBuffer') : null; } catch (e) { hit = null; }
  if (!hit) return env.ASSETS.fetch(request);
  const ext = (file.split('.').pop() || '').toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml'
    : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
    : ext === 'mp4' ? 'video/mp4' : ext === 'webm' ? 'video/webm' : 'application/octet-stream';
  return new Response(hit, {
    /* صور البانل اسمها فيه جزء عشوائي، فمفيش خطر إن نسخة قديمة تفضل معروضة:
       كاش سنة في المتصفح = مش طلب الوركر ولا قراية تخزين في الزيارة الجاية. */
    headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' }
  });
}

function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/* مفتاح صفحة النص من مسارها: الخصوصية والشروط والأدلة ليها مفاتيح ثابتة،
   وأي صفحة تانية (زي أقسام ضيفها من اللوحة) بتاخد مفتاحها من الslug. */
function pgKeyForPath(path) {
  const map = {
    '/privacy': 'privacy', '/terms': 'terms', '/about': 'about',
    '/screens': 'screens', '/garage': 'garage',
    '/guides/interior-protection': 'guide-interior',
    '/guides/screens': 'guide-screens',
    '/guides/gauges-console': 'guide-gauges',
    '/guides/tpu-film': 'guide-tpu',
    '/guides/which-kit-fits': 'guide-fit',
    '/guides/pre-cut-vs-hand-cut-ppf': 'guide-cut',
    '/guides/warranty-system': 'guide-warranty'
  };
  return map[path] || '';
}

/* الصفحة الافتراضية اللي اللوحة بتقرا منها البلوكات: نفس اللي الموقع بيرسمه
   بالحرف (نفس الكود)، من غير أي تعديل مخزّن. */
async function defaultPageInner(env, request, key) {
  const def = PAGE_DEFS.filter(function (d) { return d.key === key; })[0];
  if (!def) return null;
  const body = GUIDES[String(def.path).replace(/^\//, '')];
  if (body && body.body) {
    const html = body.body.replace('<article class="guide">', '<article class="guide" data-pg="' + key + '">');
    return pgRootInner(html, key);
  }
  if (key === 'garage') return garageBody(wantsEn(request));
  if (key === 'screens') {
    let doc = { cards: [] };
    try {
      const jr = await env.ASSETS.fetch(new Request(new URL('/assets/data/screen-cards.json', request.url).toString()));
      if (jr.ok) doc = await jr.json();
    } catch (e) { doc = { cards: [] }; }
    /* القسم مستقل: صورة الكارت من الكارت نفسه، مفيش قراءة من الكتالوج.
       تعديلات اللوحة (إخفاء موديل) بتتطبق هنا كمان. */
    doc = applyOverlay(doc, await readScreensOver(env));
    return screensBody(doc, false, cardArtFn(doc));
  }
  if (key === 'material' || key === 'credits') {
    let cat = null;
    try { cat = await assetJson(env, request, '/assets/data/catalogue.json'); } catch (e) { cat = null; }
    const html = buildSsr({ kind: { kind: 'section', name: key }, cat: cat || {}, hit: null, cards: new Set(), wa: '', price: '', trim: '' });
    return pgRootInner(html, key);
  }
  return null;
}

/* كل تعديل من اللوحة بيتسجل في سجل التعديلات بعد ما ينجح. القراءة مش بتتسجل
   عشان السجل يفضل مفيد. */
async function api(request, env, url, ctx) {
  const res = await apiInner(request, env, url, ctx);
  try {
    const method = String(request.method || 'GET').toUpperCase();
    const p = url.pathname.slice('/api/admin/'.length).replace(/\/+$/, '');
    if (method !== 'GET' && p !== 'login' && p !== 'logout' && res.status < 400) {
      const clone = res.clone();
      let body = null;
      try { body = await clone.json(); } catch (e) { body = null; }
      if (!body || body.ok !== false) {
        let who = '';
        try { const ses = await sessionFrom(request, env); who = ses && ses.user ? String(ses.user) : ''; } catch (e) {}
        await auditAdd(env, { user: who, action: p, detail: '' });
        /* كاش الحافة بتاع ملفات البيانات بيتصفّر مع أي تعديل، عشان الصفحات
           اللي بتترسم في الطلب تشوف الجديد فورًا. */
        try { await bumpSiteRev(env); } catch (e) {}
        /* رقم إصدار المحتوى — اللي بيبطّل الصفحات المولّدة — بيتغيّر مع النشر
           بس. «حفظ» مسودة في اللوحة ما يلمسش الموقع المنشور: الصفحات المولّدة
           تفضل هي اللي بتتخدم، وأول ما يتداس «انشر» الرقم يتغيّر والجديد يظهر.
           قبل كده أي حفظ (حتى مسودة) كان بيرجّع الموقع كله للرندر الحيّ، وده
           اللي بيعمل خطر 1102 على الخطة المجانية. */
        /* الحفظ والمعاينة والقراءة ما بيلمسوش المنشور: مسودة، أو توكن معاينة،
           أو فحص قايمة. الباقي (نشر، حذف عربية، لوجو…) بيغيّر المنشور فعلاً. */
        if (!/(^|\/)(save|draft|preview|scan|mint)/.test(p)) {
          try { await bumpContentRev(env); } catch (e) {}
        }
      }
    }
  } catch (e) {}
  return res;
}

async function apiInner(request, env, url, ctx) {
  const path = url.pathname.slice('/api/admin/'.length).replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  if (path === 'login' && method === 'POST') {
    const ip = clientIp(request);
    const loginKey = 'lock:login:' + ip;
    /* القفل بيمنع التخمين، مش بيمنع صاحب الحساب. بنتحقق من الباسورد الأول،
       والقفل بيتطبّق على المحاولة الغلط بس. كده صاحب الحساب بيدخل في أي وقت
       حتى لو حد تاني قفل الـIP أو قفل الدخول كله بمحاولات فاشلة. */
    const locked = tooManyFails(ip) || (await sharedFailCount(env, loginKey)) >= FAIL_LIMIT;
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const user = String(body.u || '').trim();
    const pass = normPass(body.p);
    if (!env.SESSION_SECRET) {
      return jsonResp({ ok: false, error: 'إعداد الأكونت لسه ما اكتملش على السيرفر' }, 503);
    }
    const users = await listUsers(env);
    if (!users.length) {
      return jsonResp({ ok: false, error: 'إعداد الأكونت لسه ما اكتملش على السيرفر' }, 503);
    }
    let found = null;
    for (let i = 0; i < users.length; i++) if (users[i].user === user) found = users[i];
    /* الاسم الغلط بيحسب هاش برضه، عشان الرد ما يبانش أسرع لما الاسم مش موجود */
    const stored = found ? found.hash : (users[0] && users[0].hash) || '';
    const passOk = stored ? await verifyPassword(pass, stored) : false;
    if (!found || !passOk) {
      noteFail(ip);
      noteGlobalFail();
      await noteSharedFail(env, loginKey);
      await new Promise((r) => setTimeout(r, 350));
      if (locked) return jsonResp({ ok: false, error: 'محاولات كتير. استنى ربع ساعة وجرّب تاني.' }, 429);
      return jsonResp({ ok: false, error: 'الاسم أو كلمة المرور غلط' }, 401);
    }
    fails.delete(ip);
    await clearSharedFail(env, loginKey);
    globalFails = { n: 0, at: 0, lockedUntil: 0 };
    /* أول دخول بيحوّل الحساب القديم لملف مستخدمين، عشان الصلاحيات تبقى في مكان واحد */
    if (!(await readUsersDoc(env))) await writeUsersDoc(env, [found]);
    return issueSession(env, { ok: true, user: found.user, perms: found.perms, mustChange: !!found.mustChange }, found);
  }

  if (path === 'logout' && method === 'POST') {
    /* الخروج بيمسح الجلسة من السيرفر كمان: بنزوّد رقم جلسة المستخدم، فأي نسخة
       من الكوكي — حتى لو حد نسخها قبل ما يدوس خروج — بتبقى ميتة من اللحظة دي.
       من غير كده مسح الكوكي في المتصفح بس، والنسخة المنسوخة بتفضل شغالة. */
    const gone = await sessionFrom(request, env);
    if (gone && env.CATALOGUE_KV) {
      try {
        const users = await listUsers(env);
        const me = users.filter((u) => u.id === gone.uid)[0];
        if (me) {
          me.epoch = Date.now();
          await writeUsersDoc(env, users);
          if (me.owner) await env.CATALOGUE_KV.put('admin:epoch', String(me.epoch));
        }
      } catch (e) {}
    }
    return jsonResp({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }

  const session = await sessionFrom(request, env);
  if (!session) return jsonResp({ ok: false, error: 'مش مسجل دخول' }, 401);
  if (method !== 'GET' && request.headers.get('x-inshield') !== '1') {
    return jsonResp({ ok: false, error: 'طلب مرفوض' }, 403);
  }

  /* بوابة الصلاحيات. كل مسار بيعلن اللي بيحتاجه فوق في ROUTE_PERMS، والفحص هنا
     على السيرفر قبل ما أي كود مسار يشتغل. إخفاء زرار في اللوحة مش تأمين؛ ده التأمين. */
  const routeKey = method + ' ' + path;
  if (!Object.prototype.hasOwnProperty.call(ROUTE_PERMS, routeKey)) {
    return jsonResp({ ok: false, error: 'مسار غير معروف' }, 404);
  }
  /* كلمة المرور المؤقتة الأول: حد لسه ما غيّرش كلمة مروره بيتقاله كده على أي
     مسار، مش «مش من صلاحياتك» وهو أصلاً معندوش صلاحيات لسه. */
  if (session.user.mustChange && !MUST_CHANGE_OK[routeKey]) {
    return jsonResp({ ok: false, code: 'must_change', error: 'لازم تغيّر كلمة المرور المؤقتة الأول' }, 403);
  }
  const needPerm = ROUTE_PERMS[routeKey];
  if (needPerm && needPerm.length && !hasPerm(session.user, needPerm)) {
    return jsonResp({ ok: false, code: 'no_perm', need: needPerm, error: 'القسم ده مش من صلاحياتك' }, 403);
  }

  /* مسارات المرحلة هـ و و. بترجع null لو المسار مش بتاعها، فباقي الوركر بيكمّل. */
  const ext2 = await ext2Api(request, env, path, method, url, session);
  if (ext2) return ext2;

  /* معاينة: بنعمل توكن للجزء، والطلب اللي جاي بيه بيشوف المسودة */
  if (path === 'preview/mint' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    const r = await mintPreview(env, body && body.part, body && body.path);
    return jsonResp(r, r.ok ? 200 : 400);
  }

  /* بيانات الموقع: واتساب، تليفون، سوشيال، لوكيشن، لوجو. مسودة ونشر. */
  if (path.indexOf('site-data') === 0) {
    const sd = await siteApi(path, method, request, env, { canPublish: hasPerm(session.user, ['site.publish']) });
    if (sd) return jsonResp(sd, sd.ok ? 200 : 400);
  }

  /* نصوص الموقع: قايمة من الموقع نفسه، تعديل، حفظ فوري، وتثبيت في الريبو. */
  if (path.indexOf('texts') === 0) {
    const tx = await textsApi(path, method, request, env, { canPublish: hasPerm(session.user, ['texts.publish']) });
    if (tx) return jsonResp(tx, tx.ok ? 200 : 400);
  }

  /* نصوص الصفحات: الخصوصية والشروط والخامات وكروت المشاركة والأدلة. نفس
     فكرة نصوص الموقع، بس لكل صفحة لوحدها وبترتيب البلوكات. */
  if (path.indexOf('pages/') === 0) {
    const pg = await pagesApi(path, method, request, env, {
      canPublish: hasPerm(session.user, ['texts.publish']),
      pageInner: async function (key) { return await defaultPageInner(env, request, key); }
    });
    if (pg) return jsonResp(pg, pg.ok ? 200 : 400);
  }

  /* مسح عربية من الكتالوج نهائيًا (مش إخفاء): بتتشال من كل الصفحات والخريطة. */
  if (path === 'models/delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const handle = String(body.handle || '').trim();
    if (!handle) return jsonResp({ ok: false, error: 'اختار عربية' }, 400);
    const doc = (await kvJson(env, 'modelDeletes:v1')) || { version: 1, handles: {} };
    doc.handles = doc.handles || {};
    if (body.undo) delete doc.handles[handle]; else doc.handles[handle] = true;
    await env.CATALOGUE_KV.put('modelDeletes:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, handle: handle, deleted: !!doc.handles[handle] });
  }
  /* ماركة جديدة من شاشة الماركات نفسها، من غير عربية. */
  if (path === 'brands/add' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const name = String(body.name || '').trim().slice(0, 60);
    const ar = String(body.ar || '').trim().slice(0, 60) || name;
    if (!name) return jsonResp({ ok: false, error: 'اكتب اسم الماركة بالإنجليزي' }, 400);
    const id = slug(name);
    if (!id) return jsonResp({ ok: false, error: 'الاسم مش صالح' }, 400);
    const doc = (await kvJson(env, 'brandAdds:v1')) || { version: 1, list: [] };
    doc.list = Array.isArray(doc.list) ? doc.list : [];
    if (!doc.list.some(function (x) { return x.id === id; })) doc.list.push({ id: id, name: name, ar: ar, at: new Date().toISOString() });
    await env.CATALOGUE_KV.put('brandAdds:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, id: id });
  }

  /* ---- تعديل عربية موجودة + مسح ماركة ---- */
  if (path === 'model-info' && method === 'GET') {
    const handle = String(url.searchParams.get('handle') || '');
    if (!handle) return jsonResp({ ok: false, error: 'اختار عربية' }, 400);
    const cat = await publishedCatalogueDoc(env, request, {});
    const edits = await readModelEdits(env);
    let row = null;
    for (const b of (cat.brands || [])) for (const m of (b.models || [])) if (m.handle === handle || m.id === handle) row = { brand: b, model: m };
    if (!row) return jsonResp({ ok: false, error: 'العربية مش موجودة في الكتالوج' }, 404);
    const m = row.model;
    const y = (m.years && m.years[0]) || [];
    return jsonResp({ ok: true, handle: row.model.handle || handle, brandId: row.brand.id, brandName: row.brand.name,
      name: m.name || '', ar: m.ar || '', yearFrom: y[0] || '', yearTo: y[1] || '',
      trims: Array.isArray(m.trims) ? m.trims : [], edited: !!edits[handle] });
  }
  if (path === 'models/edit' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const handle = String(body.handle || '').trim();
    if (!handle) return jsonResp({ ok: false, error: 'اختار عربية' }, 400);
    const name = String(body.name || '').trim().slice(0, 60);
    const ar = String(body.ar || '').trim().slice(0, 160);
    const yearFrom = parseInt(body.yearFrom, 10), yearTo = parseInt(body.yearTo, 10);
    if (!name || !ar) return jsonResp({ ok: false, error: 'اسم الموديل والعنوان مطلوبين' }, 400);
    if (!yearFrom || !yearTo || yearTo < yearFrom || yearFrom < 1990 || yearTo > 2100) return jsonResp({ ok: false, error: 'السنين مش مظبوطة' }, 400);
    const trims = String(body.trims || '').split(/[،,\n]/).map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 20);
    const doc = (await kvJson(env, 'modelEdits:v1')) || { version: 1, edits: {} };
    doc.edits = doc.edits || {};
    doc.edits[handle] = { name: name, ar: ar, years: [[yearFrom, yearTo]], trims: trims, at: new Date().toISOString() };
    await env.CATALOGUE_KV.put('modelEdits:v1', JSON.stringify(doc));
    /* لو العربية دي من اللي اللوحة ضافتها (مسودة)، بنحدّث صفها كمان عشان
       ما يبقاش فيه نسختين مختلفتين. */
    try {
      const draft = await readDraft(env);
      const row = (draft.models || []).filter(function (r) { return r.handle === handle; })[0];
      if (row) { row.name = name; row.ar = ar; row.yearFrom = yearFrom; row.yearTo = yearTo; row.trims = trims; draft.updatedAt = new Date().toISOString(); await env.CATALOGUE_KV.put('draft:v1', JSON.stringify(draft)); }
    } catch (e) {}
    return jsonResp({ ok: true, handle: handle });
  }
  if (path === 'brands/delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String(body.id || '').trim();
    if (!id) return jsonResp({ ok: false, error: 'اختار ماركة' }, 400);
    const doc = (await kvJson(env, 'brandHides:v1')) || { version: 1, ids: {} };
    doc.ids = doc.ids || {};
    if (body.undo) delete doc.ids[id]; else doc.ids[id] = true;
    await env.CATALOGUE_KV.put('brandHides:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, id: id, hidden: !!doc.ids[id] });
  }

  if (path === 'username' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const current = normPass(body.current);
    const user = String(body.user || '').trim();
    if (!(await verifyPassword(current, session.user.hash))) return jsonResp({ ok: false, error: 'كلمة المرور الحالية غلط' }, 401);
    if (user.length < 3) return jsonResp({ ok: false, error: 'اسم المستخدم لازم ٣ حروف على الأقل' }, 400);
    if (!/^[A-Za-z0-9._@-]+$/.test(user)) return jsonResp({ ok: false, error: 'حروف إنجليزي وأرقام ونقطة أو شرطة بس' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const users = await listUsers(env);
    for (const u of users) {
      if (u.id !== session.uid && String(u.user).toLowerCase() === user.toLowerCase()) {
        return jsonResp({ ok: false, error: 'الاسم ده مستخدم عند حد تاني' }, 409);
      }
    }
    const me = users.filter((u) => u.id === session.uid)[0];
    /* نفس الاسم مش تغيير: ما بيعملش خروج للأجهزة التانية */
    if (me.user !== user) {
      me.user = user;
      me.epoch = Date.now();
      await writeUsersDoc(env, users);
      if (me.owner) await env.CATALOGUE_KV.put('admin:user', user);
    }
    return issueSession(env, { ok: true, changed: true, user: user }, me);
  }

  if (path === 'password' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const current = normPass(body.current);
    const next = normPass(body.next);
    const again = normPass(body.again);
    if (!(await verifyPassword(current, session.user.hash))) return jsonResp({ ok: false, error: 'كلمة المرور الحالية غلط' }, 401);
    if (next.length < 8) return jsonResp({ ok: false, error: 'الجديدة لازم ٨ حروف على الأقل' }, 400);
    if (next !== again) return jsonResp({ ok: false, error: 'الجديدة مش متطابقة في الخانتين' }, 400);
    if (next === current) return jsonResp({ ok: false, error: 'الجديدة هي هي القديمة' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const users = await listUsers(env);
    const me = users.filter((u) => u.id === session.uid)[0];
    me.hash = await hashPassword(next);
    me.mustChange = false;
    me.epoch = Date.now();
    await writeUsersDoc(env, users);
    if (me.owner) await env.CATALOGUE_KV.put('admin:pass', me.hash);
    return issueSession(env, { ok: true, changed: true }, me);
  }

  if (path === 'state' && method === 'GET') {
    const [live, draft, cat] = await Promise.all([readLive(env), readDraft(env), assetJson(env, request, '/assets/data/catalogue.json')]);
    const overrides = await overridesReport(env, request).catch(function () { return { total: 0, unpushed: 0, conflicts: [] }; });
    let staticCount = 0;
    const brands = [];
    (cat && cat.brands ? cat.brands : []).forEach((b) => {
      staticCount += (b.models || []).length;
      brands.push({ id: b.id, name: b.name, ar: b.ar });
    });
    const seen = new Set(brands.map((b) => b.id));
    const repoRows = await readRepoModels(env, request);
    /* عدد الموديلات اللي عليها رسمة فعلًا، من المانيفست المخدوم نفسه. رقم
       الكتالوج أكبر منه، والاتنين صح: اللي مش عليه رسمة مكتوب في الكتالوج
       نفسه status:"no_diagram". الداشبورد بيوري الاتنين مع بعض عشان محدش
       يقارن رقم برقم تاني ويحسب إن فيه عربيات ضايعة. */
    const manDoc = await assetJson(env, request, '/assets/data/pages-manifest.json').catch(function () { return null; });
    const platedCount = manDoc && manDoc.pages ? manDoc.pages.length : null;
    /* صف موجود في الكتالوج وفي اللوحة في نفس الوقت بيتحسب مرة واحدة. من غير ده
       الرقم على الداشبورد بيكبر لوحده لما نفس العربية تتحط من الاتنين. */
    const catHandles = new Set();
    (cat && cat.brands ? cat.brands : []).forEach((b) => (b.models || []).forEach((m) => catHandles.add(m.handle)));
    const panelRows = (repoRows.models || []).filter((r) => !catHandles.has(r.handle))
      .concat(live.models.filter((r) => !catHandles.has(r.handle) && !(repoRows.models || []).some((x) => x.handle === r.handle)));
    const allRows = panelRows;
    allRows.forEach((r) => {
      if (!seen.has(r.brandId)) { seen.add(r.brandId); brands.push({ id: r.brandId, name: r.brandName, ar: r.brandAr || r.brandName }); }
    });
    brands.sort((a, b) => String(a.name).localeCompare(String(b.name), 'en'));
    return jsonResp({
      ok: true,
      user: session.user.user,
      me: publicUser(session.user),
      perms: PERMS,
      mustChange: !!session.user.mustChange,
      liveCount: allRows.length,
      draftCount: draft.models.length,
      publishedAt: live.publishedAt || null,
      publishCount: Number(await env.CATALOGUE_KV.get('admin:publish:count').catch(function () { return 0; })) || 0,
      publishLast: await kvJson(env, 'admin:publish:last').catch(function () { return null; }),
      staticCount,
      platedCount,
      brands,
      draft: draft.models.map((r) => ({ id: r.id, brandName: r.brandName, name: r.name, ar: r.ar, years: yearsOf(r), file: r.file || null, url: r.file ? '/assets/img/drawings/' + r.file : null })),
      live: allRows.map((r) => ({ id: r.id, handle: r.handle, brandId: r.brandId, name: r.name, ar: r.ar, url: r.file ? '/assets/img/drawings/' + r.file : null })),
      overrides
    });
  }

  if (path === 'models' && method === 'GET') {
    const [cat, live] = await Promise.all([assetJson(env, request, '/assets/data/catalogue.json'), readLive(env)]);
    const rows = [];
    ((cat && cat.brands) || []).forEach((b) => {
      (b.models || []).forEach((m) => {
        rows.push({
          brand: b.name, brandAr: b.ar, brandId: b.id, model: m.name, ar: m.ar || '', handle: m.handle || m.id || '',
          years: (m.years || []).map((y) => Array.isArray(y) ? y.join('-') : y).join(' , '),
          img: !!(m.handle && m.status === 'has_diagram'),
          admin: !!m.admin
        });
      });
    });
    return jsonResp({ ok: true, total: rows.length, rows });
  }

  if (path === 'models' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const name = String(body.name || '').trim();
    const ar = String(body.ar || '').trim();
    const brandName = String(body.brandName || '').trim();
    const brandAr = String(body.brandAr || '').trim() || brandName;
    const yearFrom = parseInt(body.yearFrom, 10);
    const yearTo = parseInt(body.yearTo, 10);
    const file = String(body.file || '').trim();
    if (!name || !ar || !brandName) return jsonResp({ ok: false, error: 'لازم اسم الموديل والماركة والعنوان' }, 400);
    if (!yearFrom || !yearTo || yearTo < yearFrom || yearFrom < 1990 || yearTo > 2100) return jsonResp({ ok: false, error: 'السنين مش مظبوطة' }, 400);
    if (!/^admin-[a-z0-9-]+\.(webp|png|jpg|jpeg|svg)$/.test(file)) return jsonResp({ ok: false, error: 'لازم ترفع صورة الرسم الأول' }, 400);
    const stored = await env.CATALOGUE_KV.get('img:' + file, 'arrayBuffer');
    if (!stored) return jsonResp({ ok: false, error: 'الصورة مش موجودة، ارفعها تاني' }, 400);
    const brandId = String(body.brandId || '').trim() || slug(brandName);
    const draft = await readDraft(env);
    const handle = (String(body.handle || '').trim() || [brandId, slug(name), yearFrom + '-' + yearTo, 'interior-protection-kit'].join('-')).toLowerCase();
    if (draft.models.some((r) => r.handle === handle)) return jsonResp({ ok: false, error: 'فيه موديل بنفس العنوان في المسودة' }, 409);
    const trims = String(body.trims || '').split(/[،,\n]/).map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 20);
    const row = {
      id: 'm' + Date.now().toString(36),
      handle, brandId, brandName, brandAr, name, ar, yearFrom, yearTo, trims, file,
      createdAt: new Date().toISOString()
    };
    draft.models.push(row);
    draft.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify(draft));
    return jsonResp({ ok: true, row: { id: row.id, handle, name, ar, url: '/assets/img/drawings/' + file } });
  }

  if (path === 'delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String(body.id || '');
    const draft = await readDraft(env);
    const before = draft.models.length;
    const gone = draft.models.find((r) => r.id === id);
    draft.models = draft.models.filter((r) => r.id !== id);
    if (draft.models.length === before) return jsonResp({ ok: false, error: 'الموديل مش موجود في المسودة' }, 404);
    draft.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify(draft));
    if (gone && gone.file) {
      const live = await readLive(env);
      if (!live.models.some((r) => r.file === gone.file)) await env.CATALOGUE_KV.delete('img:' + gone.file);
    }
    return jsonResp({ ok: true });
  }

  if (path === 'upload' && method === 'POST') {
    const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : type === 'image/svg+xml' ? 'svg' : type === 'image/webp' ? 'webp'
      : type === 'video/mp4' ? 'mp4' : type === 'video/webm' ? 'webm'
      /* فيديو الآيفون بيطلع mov — كان بيترفض برسالة مش مفهومة */
      : (type === 'video/quicktime' || type === 'video/x-m4v' || type === 'video/mov' || type === 'video/m4v') ? 'mov' : '';
    if (!ext) return jsonResp({ ok: false, error: 'الملف لازم يكون صورة أو فيديو (MP4 / MOV / WebM)' }, 415);
    const isVideo = ext === 'mp4' || ext === 'webm' || ext === 'mov';
    /* الفيديو لـR2 (١٠٠ ميجا سقف عملي للرفع من الموبايل)، والصورة لـKV.
       الفيديو بيتبعت لـR2 كستريم من غير ما يتحمّل في ذاكرة الـworker،
       عشان فيديو الموبايل الكبير مايفشلش بـ1102. */
    const toR2 = isVideo && !!env.MEDIA;
    /* سقف KV الفعلي ٢٥ ميجا للقيمة؛ بنحط السقف العملي ٢٠ ميجا عشان الهامش. */
    const cap = toR2 ? 100 * 1024 * 1024 : isVideo ? 20 * 1024 * 1024 : MAX_UPLOAD;
    const tooBig = () => jsonResp({
      ok: false,
      tooBig: true,
      maxMB: Math.round(cap / (1024 * 1024)),
      error: toR2 ? 'الفيديو كبير (أكبر من ١٠٠ ميجا). قصّ المقطع أو صغّر الجودة وجرّب تاني.'
        : isVideo ? 'الفيديو كبير (أكبر من ٢٠ ميجا). اختار مقطع أقصر أو جودة أقل، وبعدين ارفعه تاني.'
        : 'الصورة كبيرة، خليها أقل من ٦ ميجا'
    }, 413);
    const declared = parseInt(request.headers.get('content-length') || '0', 10) || 0;
    if (declared && declared > cap) return tooBig();
    if (toR2) {
      const stampV = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      const fileV = 'v-' + stampV + '.' + ext;
      const ctypeV = ext === 'mp4' ? 'video/mp4' : ext === 'webm' ? 'video/webm' : 'video/quicktime';
      try {
        await env.MEDIA.put('media/' + fileV, request.body, { httpMetadata: { contentType: ctypeV } });
      } catch (e) {
        return jsonResp({ ok: false, error: 'الرفع وقف في النص. اتأكد من النت وجرّب تاني.' }, 502);
      }
      return jsonResp({ ok: true, file: fileV, bytes: declared, storage: 'r2', url: '/assets/media/' + fileV, path: 'assets/media/' + fileV });
    }
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return jsonResp({ ok: false, error: 'الملف فاضي' }, 400);
    if (buf.byteLength > cap) return tooBig();
    const head = new Uint8Array(buf.slice(0, 16));
    const okPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    const okJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const okWebp = String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
    const okSvg = String.fromCharCode(...head.slice(0, 5)).toLowerCase().includes('<svg') || String.fromCharCode(...head.slice(0, 5)).includes('<?xml');
    const okMp4 = String.fromCharCode(...head.slice(4, 8)) === 'ftyp';
    const okWebm = head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    if (isVideo) {
      if (!(ext === 'webm' ? okWebm : okMp4)) return jsonResp({ ok: false, error: 'ملف الفيديو مش صالح' }, 415);
    } else if (!(okPng || okJpg || okWebp || okSvg)) return jsonResp({ ok: false, error: 'الملف مش صورة صالحة' }, 415);
    const destParam = url.searchParams.get('dest');
    const dest = destParam === 'hero' ? 'hero' : destParam === 'gallery' ? 'gallery' : destParam === 'interior' ? 'interior' : destParam === 'brand' ? 'brand' : destParam === 'banner' ? 'banner' : destParam === 'screens' ? 'screens' : 'pages';
    const stamp = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    const file = (toR2 ? 'v-' : 'admin-') + stamp + '.' + ext;
    await env.CATALOGUE_KV.put('img:' + file, buf);
    return jsonResp({
      ok: true, file: file, bytes: buf.byteLength, storage: toR2 ? 'r2' : 'kv',
      url: dest === 'hero' ? '/assets/img/hero/' + file : dest === 'gallery' ? '/assets/media/' + file : dest === 'interior' ? '/assets/img/interiors/' + file : dest === 'brand' ? '/assets/img/brands/' + file : dest === 'banner' ? '/assets/img/banners/' + file : dest === 'screens' ? '/assets/img/screens/' + file : '/assets/img/drawings/' + file,
      path: dest === 'hero' ? 'assets/img/hero/' + file : dest === 'gallery' ? 'assets/media/' + file : dest === 'interior' ? 'assets/img/interiors/' + file : dest === 'brand' ? 'assets/img/brands/' + file : dest === 'banner' ? 'assets/img/banners/' + file : dest === 'screens' ? 'assets/img/screens/' + file : 'assets/img/drawings/' + file
    });
  }

  /* لوجو الموقع: رفع/قراءة/رجوع للأصلي. الملف نفسه بيتخزن بمفتاح img:<file>
     زي أي صورة بترتفع من اللوحة، وهنا بنحفظ بس اسم الملف. */
  if (path === 'logo' && method === 'GET') {
    const doc = await kvJson(env, 'branding:v1').catch(function () { return null; });
    return jsonResp({ ok: true, logo: (doc && doc.logo) || '', url: doc && doc.logo ? '/assets/img/banners/' + doc.logo : '' });
  }
  if (path === 'logo' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const file = String((body && body.file) || '').trim();
    if (!file || !/^admin-[a-z0-9-]+\.(png|jpe?g|webp|svg)$/i.test(file)) return jsonResp({ ok: false, error: 'ارفع صورة اللوجو الأول' }, 400);
    try { await env.CATALOGUE_KV.put('branding:v1', JSON.stringify({ logo: file, at: new Date().toISOString() })); }
    catch (e) { return jsonResp({ ok: false, error: 'مش قادر أحفظ اللوجو دلوقتي' }, 503); }
    kvMemBust('branding:v1');
    try { await bumpContentRev(env); } catch (e) {}
    return jsonResp({ ok: true, logo: file, url: '/assets/img/banners/' + file });
  }
  if (path === 'logo/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    try { await env.CATALOGUE_KV.delete('branding:v1'); }
    catch (e) { return jsonResp({ ok: false, error: 'مش قادر أرجّع اللوجو الأصلي دلوقتي' }, 503); }
    kvMemBust('branding:v1');
    try { await bumpContentRev(env); } catch (e) {}
    return jsonResp({ ok: true, logo: '' });
  }

  if (path === 'unpublish' && method === 'POST') {    let body = {};
    try { body = await request.json(); } catch (e) {}
    const handle = String(body.handle || '');
    const repoDoc = await readRepoModels(env, request);
    const inRepo = (repoDoc.models || []).some((r) => r.handle === handle);
    const live = await readLive(env);
    const inPending = live.models.some((r) => r.handle === handle);
    const pub = await readPublished(env);
    const inPub = (pub.models || []).some((r) => r.handle === handle);
    if (!inRepo && !inPending && !inPub) return jsonResp({ ok: false, error: 'الموديل مش من اللوحة' }, 404);
    let commit = null, commitError = null;
    if (inRepo) {
      const gone = repoDoc.models.find((r) => r.handle === handle);
      const kept = repoDoc.models.filter((r) => r.handle !== handle);
      const files = [{ path: 'assets/data/admin-models.json', content: JSON.stringify({ version: 1, updated: new Date().toISOString(), models: kept }, null, 2) + '\n' }];
      if (gone && gone.file && !kept.some((r) => r.file === gone.file)) files.push({ path: 'assets/img/drawings/' + gone.file, content: null });
      try { commit = await commitFiles(env, 'InShield admin: remove ' + (gone && gone.name ? gone.name : handle) + ' from the catalogue', files); }
      catch (e) { commitError = String((e && e.message) || e); }
    }
    if (inPending) {
      live.models = live.models.filter((r) => r.handle !== handle);
      live.publishedAt = new Date().toISOString();
      await env.CATALOGUE_KV.put('live:v1', JSON.stringify(live));
    }
    /* الصفوف المنشورة في التخزين لازم تتشال كمان، وإلا عربية اتشالت تفضل على
       الموقع للأبد: الكوميت مرآة، ومحدش بيقرا منه وقت الطلب. */
    if (inPub) {
      await writePublished(env, { models: (pub.models || []).filter((r) => r.handle !== handle) });
    }
    return jsonResp({ ok: true, handle, commit, commitError, synced: !commitError,
      warning: commitError ? 'التغيير اتنشر على الموقع بس الكوميت في الريبو فشل: ' + commitError : undefined,
      removedFromPublished: inPub });
  }

  if (path === 'publish' && method === 'POST') {
    if (!env.GITHUB_TOKEN) return jsonResp({ ok: false, error: 'النشر للسيرفر مش متظبط (توكن GitHub ناقص)' }, 503);
    const draft = await readDraft(env);
    if (!draft.models.length) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة' }, 400);
    for (const r of draft.models) {
      if (!r.handle || !r.name || !r.ar || !r.brandName || !r.file) return jsonResp({ ok: false, error: 'فيه موديل ناقص بيانات' }, 400);
      if (!(await env.CATALOGUE_KV.get('img:' + r.file))) return jsonResp({ ok: false, error: 'صورة ' + r.name + ' مش موجودة' }, 400);
    }
    const repoDoc = await readRepoModels(env, request);
    const models = (repoDoc.models || []).slice();
    for (const r of draft.models) if (!models.some((x) => x.handle === r.handle)) models.push(r);
    const files = [{
      path: 'assets/data/admin-models.json',
      content: JSON.stringify({ version: 1, updated: new Date().toISOString(), models }, null, 2) + '\n'
    }];
    for (const r of draft.models) {
      const buf = await env.CATALOGUE_KV.get('img:' + r.file, 'arrayBuffer');
      if (buf) files.push({ path: 'assets/img/drawings/' + r.file, content: new Uint8Array(buf) });
    }
    const names = draft.models.map((r) => r.name).join(', ');
    /* الصفوف بتتنشر في التخزين الأول: الموقع بيقراها من هناك على طول، والكوميت
       بقى مرآة بتتحاول بعدها. توكن بايظ بيوقف المرآة مش النشر. */
    const prevPub = await readPublished(env);
    const pubModels = (prevPub.models || []).slice();
    for (const r of draft.models) if (!pubModels.some((x) => x.handle === r.handle)) pubModels.push(r);
    const publishedAt = new Date().toISOString();
    await writePublished(env, { models: pubModels });
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: add ' + names + ' (panel)', files); }
    catch (e) { commitError = String((e && e.message) || e); }
    /* لو الكوميت فشل، الرد مايقولش «تم» من غير ما يقول إن الريبو مش متزامن. */
    /* live:v1 بيفضل بيتكتب كنسخة سريعة، والديبلوي بيمسحه زي ما كان */
    const live = await readLive(env);
    for (const r of draft.models) if (!live.models.some((x) => x.handle === r.handle)) live.models.push(r);
    live.publishedAt = publishedAt;
    await env.CATALOGUE_KV.put('live:v1', JSON.stringify(live));
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify({ models: [], updatedAt: publishedAt }));
    return jsonResp({
      ok: true,
      publishCount: await bumpPublish(env, 'catalogue'),
      commit,
      commitError,
      publishedAt: publishedAt,
      count: models.length,
      links: draft.models.map((r) => ({ name: r.name, ar: r.ar, url: '/#/kit/' + r.brandId + '/' + r.handle, image: '/assets/img/drawings/' + r.file }))
    });
  }

  if (path === 'theme' && method === 'GET') {
    const defaults = await readShippedTheme(env, request);
    const draftDoc = await kvJson(env, 'theme:draft');
    const liveDoc = await kvJson(env, 'theme:live');
    const draft = themeFromDoc(draftDoc);
    const live = themeFromDoc(liveDoc);
    const effective = live || defaults;
    const differs = draft && effective ? THEME_TOKENS.some((t) => draft[t] !== effective[t]) : !!draft;
    return jsonResp({
      ok: true,
      groups: THEME_GROUPS,
      pairs: TEXT_PAIRS,
      defaults,
      draft,
      published: live,
      effective,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      publishedAt: (liveDoc && liveDoc.publishedAt) || null,
      hasDraft: !!draft,
      differs: differs,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  /* حفظ المسودة. ما بيلمسش الموقع: الموقع بيفضل على اللي منشور لحد ما تنشر. */
  if (path === 'theme' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const src = body && typeof body.tokens === 'object' ? body.tokens : {};
    const tokens = {};
    for (const t of THEME_TOKENS) {
      const v = typeof src[t] === 'string' ? src[t].trim().toLowerCase() : '';
      if (!THEME_HEX.test(v)) {
        const label = THEME_LABELS[t] || t;
        return jsonResp({ ok: false, error: 'اللون «' + label + '» مش مظبوط. لازم يكون زي #2fb45a' }, 400);
      }
      tokens[t] = v;
    }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { tokens, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('theme:draft', JSON.stringify(doc));
    const defaults = await readShippedTheme(env, request);
    const differs = defaults ? THEME_TOKENS.some((t) => tokens[t] !== defaults[t]) : true;
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'theme'), tokens, updatedAt: doc.updatedAt, differs });
  }

  /* رجّع المسودة لألوان الموقع الأصلية. */
  if (path === 'theme/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const tokens = Object.assign({}, THEME_ORIGINAL);
    const doc = { tokens, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('theme:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, tokens, updatedAt: doc.updatedAt });
  }

  if (path === 'theme/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('theme:draft');
    return jsonResp({ ok: true });
  }

  /* النشر بقى خطوتين مستقلتين. الأول theme:live في التخزين، لأن ده اللي الموقع
     بيقراه في /theme.css؛ وبعده الكوميت على الريبو كمرآة. الكوميت لو فشل
     (توكن بايظ، أو GitHub واقع) الألوان بتبان على الموقع برضه، والرد بيقول
     إن المرآة فشلت بدل ما النشر كله يفشل. */
  if (path === 'theme/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let tokens = body && typeof body.tokens === 'object' ? themeFromDoc({ tokens: body.tokens }) : null;
    if (!tokens) tokens = themeFromDoc(await kvJson(env, 'theme:draft'));
    if (!tokens) return jsonResp({ ok: false, error: 'مفيش ألوان مظبوطة تنشرها' }, 400);
    const doc = {
      version: 2,
      updated: new Date().toISOString(),
      note: 'ألوان الموقع كلها. كل قيمة هنا هي اللون اللي التصميم بيشتغل بيه، واللوحة (/admin) بتكتب فوقها. الملف بيتكتب من اللوحة لما تنشر.',
      tokens
    };
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    await env.CATALOGUE_KV.put('theme:live', JSON.stringify({ tokens, publishedAt: doc.updated }));
    await env.CATALOGUE_KV.delete('theme:draft');
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        commit = await commitFiles(env, 'InShield admin: ألوان الموقع من اللوحة', [
          { path: 'assets/data/theme.json', content: JSON.stringify(doc, null, 2) + '\n' }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    return jsonResp({ ok: true, commit, commitError, tokens, publishedAt: doc.updated });
  }

  /* ---- خطوط الموقع ---- */
  if (path === 'fonts' && method === 'GET') {
    const shipped = await readShippedFonts(env, request);
    const draftDoc = await kvJson(env, 'fonts:draft');
    const liveDoc = await kvJson(env, 'fonts:live');
    const draft = fontsFromDoc(draftDoc);
    const live = fontsFromDoc(liveDoc);
    const effective = live || shipped;
    const keys = ['family', 'scale', 'headWeight', 'lineHeight'];
    const differs = draft ? keys.some((k) => draft[k] !== effective[k]) : false;
    return jsonResp({
      ok: true,
      families: FONT_FAMILIES,
      weights: FONT_WEIGHTS,
      lines: FONT_LINES,
      scaleMin: FONT_SCALE_MIN,
      scaleMax: FONT_SCALE_MAX,
      defaults: shipped,
      draft: draft,
      published: live,
      effective: effective,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      publishedAt: (liveDoc && liveDoc.publishedAt) || null,
      hasDraft: !!draft,
      differs: differs,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  /* حفظ المسودة. الموقع ما بيتلمسش لحد ما تنشر. */
  if (path === 'fonts' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const src = body && typeof body.fonts === 'object' ? body.fonts : body;
    const fam = String((src && src.family) || '');
    if (!FONT_FAMILIES.some((f) => f.id === fam)) return jsonResp({ ok: false, error: 'الخط ده مش من الخطوط المتاحة' }, 400);
    const sc = Number(src && src.scale);
    if (!Number.isFinite(sc) || sc < FONT_SCALE_MIN || sc > FONT_SCALE_MAX) return jsonResp({ ok: false, error: 'حجم النص لازم يكون بين ' + FONT_SCALE_MIN + ' و' + FONT_SCALE_MAX }, 400);
    const w = Number(src && src.headWeight);
    if (FONT_WEIGHTS.indexOf(w) === -1) return jsonResp({ ok: false, error: 'وزن العناوين لازم يكون واحد من ' + FONT_WEIGHTS.join(' / ') }, 400);
    const lh = Number(src && src.lineHeight);
    if (FONT_LINES.indexOf(lh) === -1) return jsonResp({ ok: false, error: 'تباعد السطور لازم يكون واحد من ' + FONT_LINES.join(' / ') }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const fonts = normalizeFonts({ family: fam, scale: sc, headWeight: w, lineHeight: lh });
    const doc = { fonts: fonts, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('fonts:draft', JSON.stringify(doc));
    const shipped = await readShippedFonts(env, request);
    const differs = ['family', 'scale', 'headWeight', 'lineHeight'].some((k) => fonts[k] !== shipped[k]);
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'fonts'), fonts: fonts, updatedAt: doc.updatedAt, differs: differs });
  }

  /* رجّع المسودة لخطوط الموقع الأصلية. */
  if (path === 'fonts/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const shipped = await readShippedFonts(env, request);
    const doc = { fonts: shipped, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('fonts:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, fonts: shipped, updatedAt: doc.updatedAt });
  }

  if (path === 'fonts/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('fonts:draft');
    return jsonResp({ ok: true });
  }

  /* النشر: التخزين الأول (ده اللي /fonts.css بيقراه)، وبعده الكوميت كمرآة.
     الكوميت لو فشل الخطوط بتبان على الموقع برضه، والرد بيقول إن المرآة فشلت. */
  if (path === 'fonts/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let fonts = body && typeof body.fonts === 'object' ? normalizeFonts(body.fonts) : null;
    if (!fonts) fonts = fontsFromDoc(await kvJson(env, 'fonts:draft'));
    if (!fonts) return jsonResp({ ok: false, error: 'مفيش خطوط مظبوطة تنشرها' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = {
      version: 1,
      updated: new Date().toISOString(),
      note: 'خطوط الموقع. القيم دي هي اللي الموقع شغال بيها دلوقتي، وبتتعدل من /admin.',
      fonts: fonts
    };
    await env.CATALOGUE_KV.put('fonts:live', JSON.stringify({ fonts: fonts, publishedAt: doc.updated }));
    await env.CATALOGUE_KV.delete('fonts:draft');
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        commit = await commitFiles(env, 'InShield admin: خطوط الموقع من اللوحة', [
          { path: 'assets/data/fonts.json', content: JSON.stringify(doc, null, 2) + '\n' }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    return jsonResp({ ok: true, commit: commit, commitError: commitError, fonts: fonts, publishedAt: doc.updated });
  }

  /* الزينة (المناسبات). */
  if (path === 'occasions' && method === 'GET') {
    const live = await readOccLive(env);
    const draftDoc = await kvJson(env, OCC_KEY_DRAFT);
    const draft = draftDoc ? occClean(draftDoc) : null;
    const today = cairoToday();
    const act = activeOccasion(live, today);
    return jsonResp({ ok: true, published: live || { items: [] }, isDefault: !live, draft: draft, hasDraft: !!draft, active: act ? act.id : null, today: today, overlays: OCC_OVERLAYS, frames: OCC_FRAMES, max: OCC_MAX, canPublish: hasPerm(session.user, ['theme.publish']) });
  }
  if (path === 'occasions/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const doc = occClean(body);
    if (!doc) return jsonResp({ ok: false, error: 'مفيش مناسبات تحفظها' }, 400);
    await env.CATALOGUE_KV.put(OCC_KEY_DRAFT, JSON.stringify(Object.assign({}, doc, { updatedAt: new Date().toISOString() })));
    return jsonResp({ ok: true, doc: doc, draft: true });
  }
  if (path === 'occasions/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(OCC_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'occasions/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draftDoc = await kvJson(env, OCC_KEY_DRAFT);
    const doc = draftDoc ? occClean(draftDoc) : null;
    if (!doc) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(OCC_KEY_LIVE, JSON.stringify(Object.assign({}, doc, { publishedAt: publishedAt })));
    await env.CATALOGUE_KV.delete(OCC_KEY_DRAFT);
    return jsonResp({ ok: true, doc: doc, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'occasions') });
  }

  /* بوب أب الخصم. */
  if (path === 'popup' && method === 'GET') {
    const live = await readPopupLive(env);
    const draftDoc = await kvJson(env, POP_KEY_DRAFT);
    const draft = draftDoc ? popClean(draftDoc) : null;
    return jsonResp({ ok: true, published: live || popClean({}), isDefault: !live, draft: draft, hasDraft: !!draft, pages: POP_PAGES, canPublish: hasPerm(session.user, ['sections.publish']) });
  }
  if (path === 'popup/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const doc = popClean(body);
    await env.CATALOGUE_KV.put(POP_KEY_DRAFT, JSON.stringify(Object.assign({}, doc, { updatedAt: new Date().toISOString() })));
    return jsonResp({ ok: true, doc: doc, draft: true });
  }
  if (path === 'popup/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(POP_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'popup/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draftDoc = await kvJson(env, POP_KEY_DRAFT);
    if (!draftDoc) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const doc = popClean(draftDoc);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(POP_KEY_LIVE, JSON.stringify(Object.assign({}, doc, { publishedAt: publishedAt })));
    await env.CATALOGUE_KV.delete(POP_KEY_DRAFT);
    return jsonResp({ ok: true, doc: doc, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'popup') });
  }

  /* فورم «العربية مش موجودة». */
  if (path === 'notlisted' && method === 'GET') {
    const live = await readNotListedLive(env);
    const draftDoc = await kvJson(env, NL_KEY_DRAFT);
    const draft = draftDoc ? nlClean(draftDoc) : null;
    return jsonResp({ ok: true, published: live || NL_DEFAULT, isDefault: !live, draft: draft, hasDraft: !!draft, types: NL_TYPES, max: NL_MAX, canPublish: hasPerm(session.user, ['cars.publish']) });
  }
  if (path === 'notlisted/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const doc = nlClean(body);
    if (!doc) return jsonResp({ ok: false, error: 'سيب خانة واحدة على الأقل' }, 400);
    await env.CATALOGUE_KV.put(NL_KEY_DRAFT, JSON.stringify(Object.assign({}, doc, { updatedAt: new Date().toISOString() })));
    return jsonResp({ ok: true, doc: doc, draft: true });
  }
  if (path === 'notlisted/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(NL_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'notlisted/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draftDoc = await kvJson(env, NL_KEY_DRAFT);
    const doc = draftDoc ? nlClean(draftDoc) : null;
    if (!doc) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(NL_KEY_LIVE, JSON.stringify(Object.assign({}, doc, { publishedAt: publishedAt })));
    await env.CATALOGUE_KV.delete(NL_KEY_DRAFT);
    return jsonResp({ ok: true, doc: doc, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'notlisted') });
  }

  /* القائمة اللي فوق وروابط الفوتر. */
  if (path === 'chrome' && method === 'GET') {
    const live = await readChromeLive(env);
    const draftDoc = await kvJson(env, CHROME_KEY_DRAFT);
    const draft = draftDoc ? chromeClean(draftDoc) : null;
    const published = live || await chromeDefaults(env, request);
    return jsonResp({ ok: true, published: published, isDefault: !live, draft: draft, hasDraft: !!draft, max: CHROME_MAX, canPublish: hasPerm(session.user, ['sections.publish']) });
  }
  if (path === 'chrome/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const doc = chromeClean(body);
    if (!doc || !CHROME_LISTS.some(function (k) { return doc[k] && doc[k].length; })) {
      return jsonResp({ ok: false, error: 'اكتب بند واحد على الأقل، واللينك يبدأ بـ / أو # أو http' }, 400);
    }
    await env.CATALOGUE_KV.put(CHROME_KEY_DRAFT, JSON.stringify(Object.assign({}, doc, { updatedAt: new Date().toISOString() })));
    /* مسودة القائمة: ما بتبطّلش الصفحات المولّدة. */
    return jsonResp({ ok: true, doc: doc, draft: true });
  }
  if (path === 'chrome/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(CHROME_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'chrome/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draftDoc = await kvJson(env, CHROME_KEY_DRAFT);
    const doc = draftDoc ? chromeClean(draftDoc) : null;
    if (!doc) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(CHROME_KEY_LIVE, JSON.stringify(Object.assign({}, doc, { publishedAt: publishedAt })));
    await env.CATALOGUE_KV.delete(CHROME_KEY_DRAFT);
    await bumpContentRev(env);
    return jsonResp({ ok: true, doc: doc, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'chrome') });
  }

  /* مناطق التركيب عند البيت: قايمة، ومسودة ونشر زي أي جزء. */
  if (path === 'install' && method === 'GET') {
    const live = await readInstallLive(env);
    const draftDoc = await kvJson(env, INSTALL_KEY_DRAFT);
    const draft = draftDoc ? installClean(draftDoc) : null;
    return jsonResp({ ok: true, published: live || INSTALL_DEFAULT.slice(), isDefault: !live, draft: draft, hasDraft: !!draft, max: INSTALL_MAX, canPublish: hasPerm(session.user, ['cars.publish']) });
  }
  if (path === 'install/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const list = installClean(body && body.areas);
    if (!list || !list.length) return jsonResp({ ok: false, error: 'سيب محافظة واحدة على الأقل' }, 400);
    await env.CATALOGUE_KV.put(INSTALL_KEY_DRAFT, JSON.stringify({ areas: list, updatedAt: new Date().toISOString() }));
    return jsonResp({ ok: true, areas: list, draft: true });
  }
  if (path === 'install/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(INSTALL_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'install/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draftDoc = await kvJson(env, INSTALL_KEY_DRAFT);
    const list = draftDoc ? installClean(draftDoc) : null;
    if (!list || !list.length) return jsonResp({ ok: false, error: 'مفيش قايمة في المسودة تنشرها' }, 400);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(INSTALL_KEY_LIVE, JSON.stringify({ areas: list, publishedAt: publishedAt }));
    await env.CATALOGUE_KV.delete(INSTALL_KEY_DRAFT);
    return jsonResp({ ok: true, areas: list, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'install') });
  }

  /* محافظات الشحن: قايمة بتتضاف وتتشال وتترتب، ومسودة ونشر زي أي جزء. */
  if (path === 'shipping' && method === 'GET') {
    const live = await readShippingLive(env);
    const draftDoc = await kvJson(env, SHIP_KEY_DRAFT);
    const draft = draftDoc ? shipClean(draftDoc) : null;
    /* أول مرة: بنعرض المحافظات اللي على الموقع فعلاً (من ملف الكتالوج) عشان
       الشاشة تفتح على القايمة الحقيقية مش على خانة فاضية. */
    let published = live;
    if (!published) {
      try {
        const cat = await assetJson(env, request, '/assets/data/catalogue.json');
        const rows = (cat && cat.shipping && cat.shipping.governorates) || [];
        published = rows.map(function (g) { return (g && (g.ar || g)) || ''; }).filter(Boolean);
      } catch (e) { published = []; }
    }
    return jsonResp({ ok: true, published: published || [], isDefault: !live, draft: draft, hasDraft: !!draft, max: SHIP_MAX, canPublish: hasPerm(session.user, ['cars.publish']) });
  }
  if (path === 'shipping/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const list = shipClean(body && body.governorates);
    if (!list || !list.length) return jsonResp({ ok: false, error: 'اكتب محافظة واحدة على الأقل' }, 400);
    await env.CATALOGUE_KV.put(SHIP_KEY_DRAFT, JSON.stringify({ governorates: list, updatedAt: new Date().toISOString() }));
    return jsonResp({ ok: true, governorates: list, draft: true });
  }
  if (path === 'shipping/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(SHIP_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'shipping/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draftDoc = await kvJson(env, SHIP_KEY_DRAFT);
    const list = draftDoc ? shipClean(draftDoc) : null;
    if (!list || !list.length) return jsonResp({ ok: false, error: 'مفيش قايمة في المسودة تنشرها' }, 400);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(SHIP_KEY_LIVE, JSON.stringify({ governorates: list, publishedAt: publishedAt }));
    await env.CATALOGUE_KV.delete(SHIP_KEY_DRAFT);
    return jsonResp({ ok: true, governorates: list, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'shipping') });
  }

  /* شكل الموقع: مسافات، استدارة، حجم الكارت، الظل. مسودة ونشر زي أي جزء. */
  if (path === 'shape' && method === 'GET') {
    const draftDoc = await kvJson(env, SHAPE_KEY_DRAFT);
    const liveDoc = await kvJson(env, SHAPE_KEY_LIVE);
    return jsonResp({
      ok: true,
      published: shapeClean(liveDoc),
      draft: draftDoc ? shapeClean(draftDoc) : null,
      hasDraft: !!draftDoc,
      ranges: SHAPE_RANGES,
      sizeLabels: SHAPE_SIZE_LABELS,
      shadows: SHAPE_CHOICES,
      canPublish: hasPerm(session.user, ['theme.publish'])
    });
  }
  if (path === 'shape/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const shape = shapeClean(body);
    await env.CATALOGUE_KV.put(SHAPE_KEY_DRAFT, JSON.stringify({ shape: shape, updatedAt: new Date().toISOString() }));
    return jsonResp({ ok: true, shape: shape, draft: true });
  }
  if (path === 'shape/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(SHAPE_KEY_DRAFT);
    return jsonResp({ ok: true });
  }
  if (path === 'shape/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { body = {}; }
    const draftDoc = await kvJson(env, SHAPE_KEY_DRAFT);
    const shape = (body && (body.shape || body.secGap !== undefined || body.shadow !== undefined)) ? shapeClean(body) : (draftDoc ? shapeClean(draftDoc) : null);
    if (!shape) return jsonResp({ ok: false, error: 'مفيش شكل محفوظ تنشره' }, 400);
    const publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put(SHAPE_KEY_LIVE, JSON.stringify({ shape: shape, publishedAt: publishedAt }));
    await env.CATALOGUE_KV.delete(SHAPE_KEY_DRAFT);
    return jsonResp({ ok: true, shape: shape, publishedAt: publishedAt, publishCount: await bumpPublish(env, 'shape') });
  }

  /* Web Analytics من كلاودفلير: الأرقام اللي البيكون بيبعتها، مش عدّادنا.
     قراية بس من GraphQL، والتوكن مخزّن كسيكرت في الوركر. أي فشل بيرجع
     ok:false مع السبب — الكارت بيقول مش عارف، مش صفر. */
  if (path === 'analytics' && method === 'GET') {
    if (!env.CF_ANALYTICS_TOKEN) return jsonResp({ ok: false, error: 'توكن التحليلات مش متظبط' }, 503);
    /* كان بيفهم ٧ أو ١ بس: أي مدى تاني (٣٠ يوم) كان بيرجع يوم واحد ورقم غلط. */
    const daysN = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days') || '1', 10) || 1));
    const days = daysN;
    const now = Date.now();
    const from = new Date(now - (days - 1) * 864e5).toISOString().slice(0, 10);
    const to = new Date(now).toISOString().slice(0, 10);
    const acct = env.CF_ANALYTICS_ACCOUNT || '05c8b21915ac24240b44db40dc84da85';
    const q = 'query($a:String!,$f:Date!,$t:Date!){ viewer { accounts(filter:{accountTag:$a}) {'
      + ' all: rumPageloadEventsAdaptiveGroups(limit:1, filter:{date_geq:$f, date_leq:$t}) { count sum { visits } }'
      + ' byReferer: rumPageloadEventsAdaptiveGroups(limit:8, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { refererHost } }'
      + ' byPath: rumPageloadEventsAdaptiveGroups(limit:8, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { requestPath } }'
      + ' byCountry: rumPageloadEventsAdaptiveGroups(limit:6, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { countryName } }'
      + ' byDevice: rumPageloadEventsAdaptiveGroups(limit:5, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { deviceType } }'
      + ' byBrowser: rumPageloadEventsAdaptiveGroups(limit:5, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { userAgentBrowser } }'
      + ' } } }';
    let d = null, errText = null;
    try {
      const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ query: q, variables: { a: acct, f: from, t: to } })
      });
      const j = await r.json();
      if (!r.ok || !j || !j.data || !j.data.viewer || !j.data.viewer.accounts || !j.data.viewer.accounts[0]) {
        errText = (j && j.errors && j.errors[0] && j.errors[0].message) || ('HTTP ' + r.status);
      } else { d = j.data.viewer.accounts[0]; }
    } catch (e) { errText = String((e && e.message) || e).slice(0, 120); }
    /* السرعة والـvitals من داتاست تاني. لو فشل، مش بيسقط الأرقام التانية —
       بيرجع السبب وبس، والكارت بيقول السرعة مش متاحة بدل ما يبان ناقص. */
    let vitals = null, vitalsError = null;
    try {
      const vq = 'query($a:String!,$f:Date!,$t:Date!){ viewer { accounts(filter:{accountTag:$a}) {'
        + ' wv: rumWebVitalsEventsAdaptiveGroups(limit:1, filter:{date_geq:$f, date_leq:$t}) { count quantiles { largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75 } }'

        + ' } } }';
      const vr = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ query: vq, variables: { a: acct, f: from, t: to } })
      });
      const vj = await vr.json();
      const acc = vj && vj.data && vj.data.viewer && vj.data.viewer.accounts && vj.data.viewer.accounts[0];
      if (vj && vj.errors && vj.errors.length) vitalsError = String(vj.errors[0].message || '').slice(0, 160);
      if (acc) {
        const wv = (acc.wv && acc.wv[0]) || null;
        /* وقت التحميل الكامل مش في الداتا دي — أسماء الحقول في rumPerformance
           مختلفة، وبدل ما نخمّن تاني الكارت بيقول إنه مش متاح. */
        vitals = {
          samples: wv ? wv.count : 0,
          lcp: wv && wv.quantiles ? wv.quantiles.largestContentfulPaintP75 : null,
          inp: wv && wv.quantiles ? wv.quantiles.interactionToNextPaintP75 : null,
          cls: wv && wv.quantiles ? wv.quantiles.cumulativeLayoutShiftP75 : null,
          load: null
        };
      }
    } catch (e) { vitalsError = String((e && e.message) || e).slice(0, 120); }
    if (!d) return jsonResp({ ok: false, error: 'التحليلات مش راضية ترد دلوقتي', detail: errText }, 502);
    const all = (d.all && d.all[0]) || null;
    const rows = function (arr, key) {
      return (arr || []).map(function (x) { return { k: (x.dimensions && x.dimensions[key]) || '', n: x.count || 0 }; });
    };
    return jsonResp({
      ok: true, days: days, from: from, to: to, asOf: new Date().toISOString(),
      visits: all ? (all.sum && all.sum.visits) || 0 : 0,
      pageViews: all ? all.count || 0 : 0,
      referers: rows(d.byReferer, 'refererHost'),
      paths: rows(d.byPath, 'requestPath'),
      countries: rows(d.byCountry, 'countryName'),
      devices: rows(d.byDevice, 'deviceType'),
      browsers: rows(d.byBrowser, 'userAgentBrowser'),
      vitals: vitals, vitalsError: vitalsError
    });
  }

  /* لوحة الحد اليومي: الزيارات النهاردة، والحد اللي بيقف عنده الموقع، واستهلاكنا
     إحنا. كل الأرقام من عدّادنا، وده مكتوب على الكارت نفسه. */
  /* صفحة الأرقام: الزيارات في ٧ و٣٠ يوم، وعدد الموديلات، وعدد سجلات الضمان.
     كل رقم من مصدره: الزيارات من عدّادنا، الموديلات من الكتالوج والمانيفست،
     والضمان من سجله. لو العدّاد مش مربوط بنقول كده، مش صفر. */
  /* ---------- أسعار الموديلات ----------
     سعر اختياري لكل موديل، ومفتاح عرض مستقل عنه. السعر بيتخزن في التخزين
     (مش في الريبو) عشان يتعدل من اللوحة من غير ديبلوي، وبيتقرا في مكانين:
     صفحة الموديل على السيرفر، والـJSON اللي الأبلكيشن بيقراه. */
  if (path === 'prices' && method === 'GET') {
    const shipped = await readPrices(env);
    const draft = await kvJson(env, 'prices:draft');
    const has = !!(draft && draft.handles);
    const doc = has ? draft : shipped;
    return jsonResp({
      ok: true,
      prices: doc.handles || {},
      allOff: !!doc.allOff,
      hasDraft: has,
      differs: has && canonJson({ h: doc.handles, o: !!doc.allOff }) !== canonJson({ h: shipped.handles, o: !!shipped.allOff }),
      draftUpdatedAt: (draft && draft.updatedAt) || null
    });
  }
  if (path === 'prices/off' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const shipped = await readPrices(env);
    const pdraft = await kvJson(env, 'prices:draft');
    const doc = (pdraft && pdraft.handles) ? pdraft : shipped;
    const off = !!(body && body.allOff);
    /* المفتاح الكبير علم واحد على الموقع كله، مش كتابة على كل صف: القيم وحالة
       كل صف بتفضل زي ما هي، والقفل بيمنع عرضها في كل مكان. لما يفتح، كل صف
       بيرجع لحالته هو - مش كله مفتوح. */
    doc.allOff = off;
    await env.CATALOGUE_KV.put('prices:draft', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), handles: doc.handles || {}, allOff: off }));
    const changed = Object.keys(doc.handles || {}).filter(function (k) { return String((doc.handles[k] || {}).v || '').trim(); }).length;
    return jsonResp({ ok: true, allOff: off, count: changed, prices: doc.handles || {} });
  }
  if (path === 'prices/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const handle = String((body && body.handle) || '').trim();
    if (!handle) return jsonResp({ ok: false, error: 'مفيش موديل' }, 400);
    const shipped = await readPrices(env);
    const pdraft = await kvJson(env, 'prices:draft');
    const doc = (pdraft && pdraft.handles) ? pdraft : shipped;
    const all = doc.handles || {};
    all[handle] = { v: String((body && body.value) || '').trim().slice(0, 60), show: (body && body.show) !== false };
    await env.CATALOGUE_KV.put('prices:draft', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), handles: all, allOff: !!doc.allOff }));
    return jsonResp({ ok: true, prices: all, hasDraft: true });
  }
  if (path === 'prices/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draft = await kvJson(env, 'prices:draft');
    if (!draft || !draft.handles) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    await env.CATALOGUE_KV.put('prices:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), handles: draft.handles, allOff: !!draft.allOff }));
    await env.CATALOGUE_KV.delete('prices:draft');
    auditAdd(env, 'prices/publish', 'نشر الأسعار من اللوحة');
    return jsonResp({ ok: true, prices: draft.handles, allOff: !!draft.allOff, publishedAt: new Date().toISOString() });
  }
  if (path === 'prices/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('prices:draft');
    const shipped = await readPrices(env);
    return jsonResp({ ok: true, prices: shipped.handles || {}, allOff: !!shipped.allOff, hasDraft: false });
  }

  /* فهرس الموقع: كل قسم حقيقي على الموقع في صف واحد، والصف بيفتح الشاشة اللي
     بتعدّله. اللي مفيش له شاشة بيقول كده بالكلام - مفيش زرار بيفتح شاشة فاضية. */
  if (path === 'index' && method === 'GET') {
    const sec = await readSections(env);
    const rows = [
      { name: 'الرئيسية', path: '/', state: 'شغّال', go: 'home', edit: 'أقسام الرئيسية' },
      { name: 'الكتالوج - كل الموديلات', path: '/models', state: 'شغّال', go: 'cars', edit: 'العربيات' },
      { name: 'الماركات', path: '/brands', state: 'شغّال', go: 'brands', edit: 'الماركات' },
      { name: 'العربيات الكهربائية', path: '/electric', state: 'شغّال', go: 'featured', edit: 'الأكثر مبيعاً' },
      { name: 'سابقة الأعمال', path: '/work', state: 'شغّال', go: 'gallery', edit: 'سابقة الأعمال' },
      { name: 'الضمان', path: '/warranty', state: 'شغّال', go: 'warranty', edit: 'سجل الضمان' },
      { name: 'الأسئلة الشائعة', path: '/#faq', state: 'شغّال', go: 'faq', edit: 'الأسئلة الشائعة' },
      { name: 'آراء العملاء', path: '/#reviews', state: 'شغّال', go: 'reviews', edit: 'التقييمات' },
      { name: 'البانرات', path: '/', state: 'شغّال', go: 'banners', edit: 'البانرات' },
      { name: 'ألوان الموقع', path: '/', state: 'شغّال', go: 'theme', edit: 'ألوان الموقع' },
      { name: 'الخطوط', path: '/', state: 'شغّال', go: 'fonts', edit: 'الخطوط' },
      { name: 'الأرقام والعدّاد', path: '/', state: 'شغّال', go: 'texts', edit: 'النصوص' },
      { name: 'الخامات', path: '/material', state: 'شغّال', go: 'pagetext', edit: 'نصوص الخامات', page: 'material' },
      { name: 'الشاشات والعدادات', path: '/screens', state: 'شغّال', go: 'pagetext', edit: 'نصوص الشاشات', page: 'screens' },
      { name: 'من نحن', path: '/about', state: 'شغّال', go: 'pagetext', edit: 'نصوص من نحن', page: 'about' },
      { name: 'احجز تركيب', path: '/book', state: 'شغّال', go: 'bookform', edit: 'حقول الحجز' },
      { name: 'الشروط والأحكام', path: '/terms', state: 'شغّال', go: 'pagetext', edit: 'نصوص الشروط', page: 'terms' },
      { name: 'البحث', path: '/search', state: 'شغّال', go: '', edit: '' },
      { name: 'الجراج', path: '/garage', state: 'شغّال', go: 'pagetext', edit: 'نصوص الجراج', page: 'garage' },
      { name: 'الأدلة', path: '/guides', state: 'شغّال', go: 'pagetext', edit: 'نصوص الأدلة', page: 'guide-interior' },
      { name: 'الخصوصية والشروط', path: '/privacy', state: 'شغّال', go: 'pagetext', edit: 'نصوص الخصوصية والشروط', page: 'privacy' },
      { name: 'كروت المشاركة', path: '/credits', state: 'شغّال', go: 'pagetext', edit: 'نصوص كروت المشاركة', page: 'credits' }
    ];
    for (const x of (sec.items || [])) {
      rows.push({
        name: x.titleAr || x.slug,
        path: '/' + x.slug,
        state: x.on ? (sectionHasContent(x) ? 'شغّال' : 'مقفول - مفيهوش محتوى') : 'مقفول',
        go: 'sections', edit: 'الأقسام', slug: x.slug
      });
    }
    return jsonResp({ ok: true, rows: rows });
  }

  /* ---------- الأقسام ---------- */
  if (path === 'sections' && method === 'GET') {
    const shipped = await readSections(env);
    const draft = await kvJson(env, partDraftKey('sections'));
    const hasDraft = !!(draft && Array.isArray(draft.items));
    const doc = hasDraft ? draft : shipped;
    return jsonResp({
      ok: true,
      items: doc.items || [],
      live: liveSections(shipped).map(function (x) { return x.slug; }),
      hasDraft: hasDraft,
      differs: hasDraft && canonJson(docContent(doc.items)) !== canonJson(docContent(shipped.items)),
      draftUpdatedAt: (draft && draft.updatedAt) || null
    });
  }
  if (path === 'sections/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const it = (body && body.item) || {};
    const doc = await partDraftDoc(env, 'sections', await readSections(env));
    const items = doc.items || [];
    const slug = String(it.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
    if (!slug) return jsonResp({ ok: false, error: 'اكتب اسم اللينك بالإنجليزي (حروف وأرقام وشرطات)' }, 400);
    if (RESERVED_PATHS.indexOf(slug) > -1) return jsonResp({ ok: false, error: 'الاسم ده محجوز للموقع. اختار اسم تاني.' }, 400);
    const clash = items.filter(function (x) { return x.slug === slug && x.id !== it.id; })[0];
    if (clash) return jsonResp({ ok: false, error: 'في قسم تاني بنفس اللينك ده' }, 400);
    const titleAr = String(it.titleAr || '').trim().slice(0, 120);
    if (!titleAr) return jsonResp({ ok: false, error: 'العنوان العربي مطلوب' }, 400);
    const b = it.body || {};
    const rec = {
      id: String(it.id || ('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
      slug: slug,
      titleAr: titleAr,
      titleEn: String(it.titleEn || '').trim().slice(0, 120),
      order: Number(it.order) || (items.length + 1),
      on: !!it.on,
      wa: it.wa !== false,
      price: String(it.price || '').trim().slice(0, 60),
      showPrice: it.showPrice !== false,
      items: (it.items || []).map(function (x, k) {
        return {
          id: String(x.id || ('i' + k + Math.random().toString(36).slice(2, 5))),
          titleAr: String(x.titleAr || '').slice(0, 120),
          titleEn: String(x.titleEn || '').slice(0, 120),
          lineAr: String(x.lineAr || '').slice(0, 300),
          lineEn: String(x.lineEn || '').slice(0, 300),
          image: String(x.image || ''),
          slug: String(x.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || String(x.id || ('it' + k)),
          price: String(x.price || '').trim().slice(0, 60),
          showPrice: x.showPrice !== false,
          /* المنتج: وصف طويل وصور (داخلية وخارجية). أول صورة هي صورة الكارت،
             والباقي بيظهر في صفحة المنتج. */
          descAr: String(x.descAr || '').slice(0, 2000),
          descEn: String(x.descEn || '').slice(0, 2000),
          images: (Array.isArray(x.images) ? x.images : []).map(String).filter(Boolean).slice(0, 5)
        };
      }).filter(function (x) { return x.titleAr || x.titleEn || x.image; }).slice(0, 40),
      body: {
        textAr: String(b.textAr || '').slice(0, 4000),
        textEn: String(b.textEn || '').slice(0, 4000),
        images: (b.images || []).map(String).slice(0, 8)
      },
      at: new Date().toISOString()
    };
    if (rec.on && !sectionHasContent(rec)) return jsonResp({ ok: false, error: 'القسم مفيهوش نص ولا صورة، فمش هينفع يتشغّل - القسم الفاضي مش بيظهر في القائمة' }, 400);
    const next = items.filter(function (x) { return x.id !== rec.id; });
    next.push(rec);
    doc.items = next;
    await partDraftSave(env, 'sections', doc);
    return jsonResp({ ok: true, item: rec, items: next, hasDraft: true });
  }
  if (path === 'sections/delete' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const doc = await partDraftDoc(env, 'sections', await readSections(env));
    doc.items = (doc.items || []).filter(function (x) { return x.id !== String((body && body.id) || ''); });
    await partDraftSave(env, 'sections', doc);
    return jsonResp({ ok: true, items: doc.items, hasDraft: true });
  }
  if (path === 'sections/order' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const ids = (body && body.ids);
    /* مدخلات غلط مش بتعمل 500: لازم ترجع رسالة مفهومة بدل ما الصفحة تقع. */
    if (!Array.isArray(ids)) return jsonResp({ ok: false, error: 'ترتيب الأقسام محتاج قايمة معرفات' }, 400);
    const doc = await partDraftDoc(env, 'sections', await readSections(env));
    const pos = {};
    ids.forEach(function (id, i) { pos[id] = i + 1; });
    doc.items = (doc.items || []).map(function (x) { return pos[x.id] ? Object.assign({}, x, { order: pos[x.id] }) : x; });
    await partDraftSave(env, 'sections', doc);
    return jsonResp({ ok: true, items: doc.items, hasDraft: true });
  }
  if (path === 'sections/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draft = await kvJson(env, partDraftKey('sections'));
    if (!draft || !Array.isArray(draft.items)) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const live = await partPublishDoc(env, 'sections', draft);
    SECTION_DOC = live;
    auditAdd(env, 'sections/publish', 'نشر الأقسام من اللوحة');
    return jsonResp({ ok: true, items: live.items || [], publishedAt: new Date().toISOString() });
  }
  if (path === 'sections/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(partDraftKey('sections'));
    const live = await readSections(env);
    return jsonResp({ ok: true, items: live.items || [], hasDraft: false });
  }

  /* ---------- البانرات ---------- */
  if (path === 'banners' && method === 'GET') {
    const shipped = await readBanners(env);
    const bdraft = await kvJson(env, partDraftKey('banners'));
    const bhas = !!(bdraft && Array.isArray(bdraft.items));
    const doc = bhas ? bdraft : shipped;
    let pages = BANNER_PAGES.slice();
    try { for (const x of (await readSections(env)).items || []) if (x.slug && x.on) pages.push(['/' + x.slug, (x.titleAr || x.slug) + ' (قسم)']); } catch (e) {}
    return jsonResp({ ok: true, positions: BANNER_POSITIONS, pages: pages, allOff: !!doc.allOff, items: doc.items || [],
      hasDraft: bhas, draftUpdatedAt: (bdraft && bdraft.updatedAt) || null });
  }
  if (path === 'banners/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const it = body && body.item ? body.item : {};
    const doc = await partDraftDoc(env, 'banners', await readBanners(env));
    const items = doc.items || [];
    const pos = String(it.pos || '');
    if (!BANNER_POSITIONS.some(function (p) { return p.id === pos; })) return jsonResp({ ok: false, error: 'اختار مكان البانر' }, 400);
    const file = String(it.file || '');
    if (!file) return jsonResp({ ok: false, error: 'ارفع صورة البانر الأول' }, 400);
    const link = String(it.link || '').trim();
    if (link && !/^https?:\/\//i.test(link) && link.charAt(0) !== '/') return jsonResp({ ok: false, error: 'اللينك لازم يبدأ بـ https:// أو /' }, 400);
    const sc = it.scope || { type: 'all' };
    const scope = { type: ['all', 'one', 'some'].indexOf(sc.type) > -1 ? sc.type : 'all' };
    if (scope.type === 'one') {
      if (!sc.page) return jsonResp({ ok: false, error: 'اختار الصفحة' }, 400);
      scope.page = String(sc.page);
      const known = BANNER_PAGES.some(function (x) { return x[0] === scope.page; });
      const isSection = (await readSections(env)).items.some(function (x) { return x.slug && ('/' + x.slug) === scope.page; });
      if (!known && !isSection) return jsonResp({ ok: false, error: 'الصفحة دي مش في القايمة' }, 400);
    }
    if (scope.type === 'some') {
      const pages = (sc.pages || []).map(String).filter(function (p) { return BANNER_PAGES.some(function (x) { return x[0] === p; }); });
      if (!pages.length) return jsonResp({ ok: false, error: 'اختار صفحة واحدة على الأقل' }, 400);
      scope.pages = pages;
    }
    const on = !!it.on;
    const id = String(it.id || ('b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)));
    const prev = items.filter(function (x) { return x.id === id; })[0];
    const rec = {
      id: id, title: String(it.title || '').slice(0, 80),
      altAr: String(it.altAr || '').trim().slice(0, 160), altEn: String(it.altEn || '').trim().slice(0, 160),
      file: file, poster: String(it.poster || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80), link: link, pos: pos, scope: scope, on: on,
      crop: { x: Math.max(0, Math.min(100, Number(it.crop && it.crop.x) || 50)), y: Math.max(0, Math.min(100, Number(it.crop && it.crop.y) || 50)) },
      at: (prev && prev.at) || new Date().toISOString(),
      onAt: on ? ((prev && prev.on) ? prev.onAt : new Date().toISOString()) : null
    };
    const next = items.filter(function (x) { return x.id !== id; });
    next.push(rec);
    doc.items = next;
    await partDraftSave(env, 'banners', doc);
    return jsonResp({ ok: true, item: rec, items: next, allOff: !!doc.allOff, hasDraft: true });
  }
  if (path === 'banners/delete' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String((body && body.id) || '');
    const doc = await partDraftDoc(env, 'banners', await readBanners(env));
    doc.items = (doc.items || []).filter(function (x) { return x.id !== id; });
    await partDraftSave(env, 'banners', doc);
    return jsonResp({ ok: true, items: doc.items, allOff: !!doc.allOff, hasDraft: true });
  }
  if (path === 'banners/off' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    /* المفتاح الكبير بيمشي على المنشور والمسودة مع بعض: وظيفته إنه يطفي
       البانرات حالًا، مش يستنى نشر. */
    const doc = await readBanners(env);
    doc.allOff = !!(body && body.allOff);
    await env.CATALOGUE_KV.put(partLiveKey('banners'), JSON.stringify(doc));
    const bd = await kvJson(env, partDraftKey('banners'));
    if (bd) { bd.allOff = doc.allOff; await env.CATALOGUE_KV.put(partDraftKey('banners'), JSON.stringify(bd)); }
    BANNER_DOC = doc;
    return jsonResp({ ok: true, allOff: doc.allOff });
  }
  if (path === 'banners/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draft = await kvJson(env, partDraftKey('banners'));
    if (!draft || !Array.isArray(draft.items)) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const live = await partPublishDoc(env, 'banners', draft);
    BANNER_DOC = live;
    auditAdd(env, 'banners/publish', 'نشر البانرات من اللوحة');
    return jsonResp({ ok: true, items: live.items || [], allOff: !!live.allOff, publishedAt: new Date().toISOString() });
  }
  if (path === 'banners/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(partDraftKey('banners'));
    const live = await readBanners(env);
    return jsonResp({ ok: true, items: live.items || [], allOff: !!live.allOff, hasDraft: false });
  }

  /* ---- قبل/بعد ----
     العنصر = صورتين لنفس العربية + ربط بصفحة + كابشن بالعربي والإنجليزي + مفتاح
     تشغيل. الحفظ في مسودة، والنشر هو اللي بيطلعه على الموقع. */
  if (path === 'beforeafter' && method === 'GET') {
    const shipped = baClean(await readBeforeAfter(env));
    const bdraft = await kvJson(env, partDraftKey('beforeafter'));
    const bhas = !!(bdraft && Array.isArray(bdraft.items));
    const doc = bhas ? baClean(bdraft) : shipped;
    return jsonResp({
      ok: true, services: BA_SERVICES, items: doc.items || [],
      hasDraft: bhas, differs: bhas && canonJson(doc.items) !== canonJson(shipped.items),
      draftUpdatedAt: (bdraft && bdraft.updatedAt) || null
    });
  }
  if (path === 'beforeafter/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const it = (body && body.item) || {};
    const doc = await partDraftDoc(env, 'beforeafter', baClean(await readBeforeAfter(env)));
    if (!String(it.before || '')) return jsonResp({ ok: false, error: 'ارفع صورة «قبل» الأول' }, 400);
    if (!String(it.after || '')) return jsonResp({ ok: false, error: 'ارفع صورة «بعد» الأول' }, 400);
    const rec = baCleanItem(it);
    if (!rec) return jsonResp({ ok: false, error: 'الصور مش مقروءة — ارفعهم تاني' }, 400);
    const target = String(it.id || '');
    const prev = (doc.items || []).filter(function (x) { return x.id === rec.id || (target && x.id === target); })[0];
    if (prev) { rec.id = prev.id; rec.at = prev.at; rec.onAt = rec.on ? (prev.onAt || new Date().toISOString()) : null; }
    const next = (doc.items || []).filter(function (x) { return x.id !== rec.id; });
    next.push(rec);
    doc.items = next;
    await partDraftSave(env, 'beforeafter', doc);
    const clean = baClean(doc);
    return jsonResp({ ok: true, item: rec, items: clean.items, hasDraft: true });
  }
  if (path === 'beforeafter/delete' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String((body && body.id) || '');
    const doc = await partDraftDoc(env, 'beforeafter', baClean(await readBeforeAfter(env)));
    doc.items = (doc.items || []).filter(function (x) { return x.id !== id; });
    await partDraftSave(env, 'beforeafter', doc);
    return jsonResp({ ok: true, items: baClean(doc).items, hasDraft: true });
  }
  if (path === 'beforeafter/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draft = await kvJson(env, partDraftKey('beforeafter'));
    if (!draft || !Array.isArray(draft.items)) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const clean = baClean(draft);
    const live = await partPublishDoc(env, 'beforeafter', clean);
    BA_DOC = live;
    auditAdd(env, 'beforeafter/publish', 'نشر صور قبل/بعد من اللوحة');
    return jsonResp({ ok: true, items: live.items || [], publishedAt: new Date().toISOString() });
  }
  if (path === 'beforeafter/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(partDraftKey('beforeafter'));
    const live = baClean(await readBeforeAfter(env));
    return jsonResp({ ok: true, items: live.items || [], hasDraft: false });
  }

  /* ---- قسم الشاشات والعدادات ----
     القسم بيتولد من ملفين في الريبو، واللوحة بتحط طبقة فوقهم: رسمة لموديل،
     إخفاء موديل، واستيراد صور بالجملة. الملفين ما بيتلمسوش. */
  if (path === 'screens' && method === 'GET') {
    let cardsDoc = { cards: [] }, manifest = {};
    try { cardsDoc = await assetJson(env, request, '/assets/data/screen-cards.json'); } catch (e) {}
    try { manifest = await assetJson(env, request, '/assets/data/screens-drawings.json'); } catch (e) { manifest = {}; }
    const liveDoc = await readScreensOver(env);
    const draft = await kvJson(env, partDraftKey('screens'));
    const hasDraft = !!(draft && (draft.draws || draft.hidden));
    const doc = hasDraft ? screensClean(draft) : liveDoc;
    const list = screensList(cardsDoc, manifest, doc);
    return jsonResp({
      ok: true, items: list, counts: screensCounts(list), parts: SCREENS_PARTS,
      hasDraft: hasDraft, draftUpdatedAt: (draft && draft.updatedAt) || null
    });
  }
  if (path === 'screens/draw' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const modelId = modelIdFromName((body && body.modelId) || '');
    const file = String((body && body.file) || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 90);
    if (!modelId) return jsonResp({ ok: false, error: 'اختار الموديل الأول' }, 400);
    if (!file) return jsonResp({ ok: false, error: 'ارفع صورة الرسمة الأول' }, 400);
    const doc = await partDraftDoc(env, 'screens', screensClean(await readScreensOver(env)));
    const clean = screensClean(doc);
    clean.draws[modelId] = { file: file, at: new Date().toISOString() };
    await partDraftSave(env, 'screens', clean);
    return jsonResp({ ok: true, modelId: modelId, file: file, hasDraft: true });
  }
  if (path === 'screens/draw/remove' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const modelId = modelIdFromName((body && body.modelId) || '');
    const doc = screensClean(await partDraftDoc(env, 'screens', screensClean(await readScreensOver(env))));
    delete doc.draws[modelId];
    await partDraftSave(env, 'screens', doc);
    return jsonResp({ ok: true, modelId: modelId, hasDraft: true });
  }
  if (path === 'screens/hide' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const modelId = modelIdFromName((body && body.modelId) || '');
    if (!modelId) return jsonResp({ ok: false, error: 'اختار الموديل' }, 400);
    const doc = screensClean(await partDraftDoc(env, 'screens', screensClean(await readScreensOver(env))));
    const want = !!(body && body.hidden);
    const at = doc.hidden.indexOf(modelId);
    if (want && at < 0) doc.hidden.push(modelId);
    if (!want && at > -1) doc.hidden.splice(at, 1);
    await partDraftSave(env, 'screens', doc);
    return jsonResp({ ok: true, modelId: modelId, hidden: want, hasDraft: true });
  }
  if (path === 'screens/import' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const rows = (body && Array.isArray(body.files)) ? body.files : [];
    if (!rows.length) return jsonResp({ ok: false, error: 'مفيش صور في الاستيراد' }, 400);
    if (rows.length > 400) return jsonResp({ ok: false, error: 'الاستيراد الواحد ٤٠٠ صورة بالكتير — قسّمهم على دفعتين' }, 400);
    let cardsDoc = { cards: [] };
    try { cardsDoc = await assetJson(env, request, '/assets/data/screen-cards.json'); } catch (e) {}
    const known = {};
    for (const c of (cardsDoc.cards || [])) if (c && c.modelId) known[c.modelId] = 1;
    const doc = screensClean(await partDraftDoc(env, 'screens', screensClean(await readScreensOver(env))));
    const saved = [], skipped = [];
    for (const r of rows) {
      const file = String((r && r.file) || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 90);
      const name = String((r && r.name) || '');
      const id = modelIdFromName(name || file);
      if (!file) { skipped.push({ name: name, why: 'الملف مش مرفوع' }); continue; }
      if (!id || !known[id]) { skipped.push({ name: name || file, why: 'مفيش موديل بالاسم ده في قسم الشاشات' }); continue; }
      doc.draws[id] = { file: file, at: new Date().toISOString() };
      saved.push({ modelId: id, name: name || file });
    }
    await partDraftSave(env, 'screens', doc);
    return jsonResp({ ok: true, saved: saved, skipped: skipped, hasDraft: true });
  }
  if (path === 'screens/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draft = await kvJson(env, partDraftKey('screens'));
    if (!draft) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const live = await partPublishDoc(env, 'screens', screensClean(draft));
    auditAdd(env, 'screens/publish', 'نشر قسم الشاشات من اللوحة');
    return jsonResp({ ok: true, draws: Object.keys(live.draws || {}).length, hidden: (live.hidden || []).length, publishedAt: new Date().toISOString() });
  }
  if (path === 'screens/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(partDraftKey('screens'));
    const live = await readScreensOver(env);
    return jsonResp({ ok: true, draws: Object.keys(live.draws || {}).length, hidden: (live.hidden || []).length, hasDraft: false });
  }

  if (path === 'numbers' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json').catch(function () { return null; });
    const manDoc = await assetJson(env, request, '/assets/data/pages-manifest.json').catch(function () { return null; });
    let catalogue = 0;
    ((cat && cat.brands) || []).forEach(function (b) { catalogue += (b.models || []).length; });
    const plated = manDoc && manDoc.pages ? manDoc.pages.length : null;
    const live = await readLive(env).catch(function () { return { models: [] }; });
    const panelRows = (live.models || []).length;
    let warranty = null;
    try { warranty = (await warrantyList(env)).length; } catch (e) { warranty = null; }
    let views = null, viewsError = null;
    if (!env.VIEWS) {
      viewsError = 'العدّاد مش مربوط على السيرفر';
    } else {
      try {
        const stub = env.VIEWS.get(env.VIEWS.idFromName('v1'));
        const d = await stub.fetch('https://views/days?n=30').then(function (r) { return r.json(); });
        const days = (d && d.days) || [];
        const sum = function (n) {
          const tail = days.slice(-n);
          return {
            days: tail.length,
            opens: tail.reduce(function (a, x) { return a + (x.opens || 0); }, 0),
            taps: tail.reduce(function (a, x) { return a + (x.taps || 0); }, 0)
          };
        };
        views = { week: sum(7), month: sum(30), busiest: (d && d.busiest) || null };
      } catch (e) { viewsError = 'العدّاد مش راضي يرد دلوقتي'; }
    }
    return jsonResp({
      ok: true,
      models: { catalogue: catalogue, plated: plated, panel: panelRows },
      warranty: warranty,
      views: views,
      viewsError: viewsError,
      publish: { count: Number(await env.CATALOGUE_KV.get('admin:publish:count')) || 0, last: await kvJson(env, 'admin:publish:last').catch(function () { return null; }) },
      day: utcDay()
    });
  }

  if (path === 'quota' && method === 'GET') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const day = utcDay();
    let opens = 0, last = null, busiestViews = null, days = [], tapsToday = 0, tapsWindow = 0, usage = { worker: 0, kv_read: 0, kv_write: 0 }, busiestUsage = null;
    let sources = { facebook: 0, google: 0, ads: 0, whatsapp: 0, hosts: [] };
    let yesterday = { opens: 0, taps: 0 }, week = { days: 0, opens: 0, taps: 0 }, allTime = { opens: 0, taps: 0, firstDay: null };
    let topOpens = [], topTaps = [];
    let todayKnown = false;
    try {
      const stub = env.VIEWS.get(env.VIEWS.idFromName('v1'));
      /* كل قراية لوحدها: لو واحدة فيهم وقعت، الباقي بيتعرض بدل ما الكارت يفضى. */
      const ask = (u) => stub.fetch(u).then((r) => r.json()).catch(function () { return null; });
      const [d1, d2, d3, d4, d5, d6] = await Promise.all([
        ask('https://views/day?d=' + day), ask('https://views/days?n=14'), ask('https://views/usage?d=' + day),
        ask('https://views/top?days=7'), ask('https://views/top-taps?days=7'), ask('https://views/total')]);
      if (!d1 && !d2) return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502);
      /* لو قراية النهاردة لوحدها وقعت، الكارت بيقول مش عارف — مش صفر. */
      todayKnown = !!d1;
      opens = (d1 && d1.opens) || 0; last = (d1 && d1.last) || null; tapsToday = (d1 && d1.taps) || 0;
      sources = (d1 && d1.sources) || sources;
      /* النهاردة/امبارح/الأسبوع/من الأول: التواريخ بتتحسب هنا بـ UTC، مش في المتصفح. */
      const dayKey = function (back) { return new Date(Date.now() - back * 864e5).toISOString().slice(0, 10); };
      const byDay = {};
      ((d2 && d2.days) || []).forEach(function (x) { byDay[x.day] = x; });
      const y = byDay[dayKey(1)];
      yesterday = { day: dayKey(1), opens: (y && y.opens) || 0, taps: (y && y.taps) || 0 };
      let wOpens = 0, wTaps = 0;
      ((d2 && d2.days) || []).slice(-7).forEach(function (x) { wOpens += x.opens || 0; wTaps += x.taps || 0; });
      week = { days: Math.min(7, ((d2 && d2.days) || []).length), opens: wOpens, taps: wTaps };
      allTime = { opens: (d6 && d6.opens) || 0, taps: (d6 && d6.taps) || 0, firstDay: (d6 && d6.firstDay) || null };
      topOpens = ((d4 && d4.rows) || []).slice(0, 10);
      topTaps = ((d5 && d5.rows) || []).filter(function (r) { return (r.brand || '') !== '' || (r.model || '') !== ''; }).slice(0, 10);
      /* الاسم العربي للعربية، عشان القوايم تتقري مش تتحل بالهاندل. */
      try {
        const cat = await assetJson(env, request, '/assets/data/catalogue.json');
        const names = {};
        ((cat && cat.brands) || []).forEach(function (bb) {
          (bb.models || []).forEach(function (mm) { names[bb.id + '/' + mm.id] = { ar: mm.ar || mm.name, brand: bb.ar || bb.name }; });
        });
        const lab = function (row) {
          const hit = names[row.brand + '/' + row.model];
          return hit ? (hit.brand + ' ' + hit.ar) : (row.brand + ' / ' + row.model);
        };
        topOpens = topOpens.map(function (r) { return { n: r.n, label: lab(r) }; });
        topTaps = topTaps.map(function (r) { return { n: r.n, label: lab(r) }; });
      } catch (e) {
        topOpens = topOpens.map(function (r) { return { n: r.n, label: r.brand + ' / ' + r.model }; });
        topTaps = topTaps.map(function (r) { return { n: r.n, label: r.brand + ' / ' + r.model }; });
      }
      tapsWindow = (d2 && d2.tapsTotal) || 0;
      days = (d2 && d2.days) || []; busiestViews = (d2 && d2.busiest) || null;
      usage = { worker: (d3 && d3.worker) || 0, kv_read: (d3 && d3.kv_read) || 0, kv_write: (d3 && d3.kv_write) || 0 };
      busiestUsage = (d3 && d3.busiest) || null;
    } catch (e) {
      return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502);
    }
    return jsonResp({ ok: true, day: day, opens: opens, taps: tapsToday, tapsWindow: tapsWindow, last: last, days: days, busiestViews: busiestViews, sources: sources,
      yesterday: yesterday, week: week, allTime: allTime, topOpens: topOpens, topTaps: topTaps, todayKnown: todayKnown,
      usage: usage, busiestUsage: busiestUsage, limits: LIMITS, perView: PER_VIEW });
  }

  /* شكل الزيارات في يوم: كام صفحة مختلفة وكام مرة. قراءة بس. */
  if (path === 'day-rows' && method === 'GET') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(url.searchParams.get('d') || '')) ? String(url.searchParams.get('d')) : utcDay();
    try {
      const r = await env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/day-rows?d=' + d);
      const j = await r.json();
      return jsonResp({ ok: true, day: j.day, total: j.total, pages: j.pages, rows: j.rows });
    } catch (e) { return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502); }
  }

  /* مسح نقرات يوم واحد. للتنضيف بس: الصفوف اللي كتبناها إحنا وقت التجربة.
     مش بيلمس الفتحات، وبيتحادد باليوم، ومحتاج نفس صلاحية قراية العدّاد. */
  if (path === 'taps/clear' && method === 'POST') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(url.searchParams.get('d') || '')) ? String(url.searchParams.get('d')) : utcDay();
    try {
      const r = await env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/taps-clear?d=' + d, { method: 'POST' });
      const j = await r.json();
      return jsonResp({ ok: true, day: d, cleared: j && j.cleared });
    } catch (e) { return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502); }
  }

  /* قراءة العدّاد. بتتنادى من اللوحة بس، ورا الجلسة. */
  if (path === 'views' && method === 'GET') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const days = url.searchParams.get('days') === '30' ? 30 : 7;
    let data = null;
    try {
      const r = await env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/top?days=' + days);
      data = await r.json();
    } catch (e) {
      return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502);
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const names = {};
    ((cat && cat.brands) || []).forEach(function (b) {
      (b.models || []).forEach(function (mm) { names[b.id + '/' + mm.id] = { ar: mm.ar || mm.name, brand: b.ar || b.name }; });
    });
    const rows = (data.rows || []).map(function (row) {
      const hit = names[row.brand + '/' + row.model];
      return { brand: row.brand, model: row.model, n: row.n, label: hit ? hit.ar : row.brand + ' / ' + row.model, known: !!hit };
    });
    return jsonResp({ ok: true, days: data.days, since: data.since, total: data.total, last: data.last || null, rows: rows });
  }

  /* ---- السلايدر ---- */
  if (path === 'slides' && method === 'GET') {
    const shipped = await readShippedSlides(env, request);
    const published = await livePublishedSlides(env, request);
    /* اللي على الموقع فعلاً: المنشور من اللوحة، وإلا الملف. */
    const effective = published || shipped;
    const draftDoc = await kvJson(env, 'slides:draft');
    let draft = null;
    if (draftDoc && draftDoc.slides) {
      const v = validateSlides(draftDoc.slides);
      if (v.ok) draft = v.slides;
    }
    const differs = !!draft && JSON.stringify(draft) !== JSON.stringify(effective);
    return jsonResp({
      ok: true,
      slides: draft || effective,
      shipped: shipped,
      published: published,
      draft: draft,
      hasDraft: !!draft,
      differs: differs,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      kinds: SLIDE_KINDS,
      max: MAX_SLIDES,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'slides/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const v = validateSlides(body.slides);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { slides: v.slides, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('slides:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, slides: v.slides, updatedAt: doc.updatedAt });
  }

  if (path === 'slides/reset' && method === 'POST') {
    const shipped = await readShippedSlides(env, request);
    /* «رجّع الشرائح المنشورة» يعني اللي على الموقع فعلاً. */
    const live = shipped;
    if (!live.length) return jsonResp({ ok: false, error: 'مفيش شرائح منشورة أقراها' }, 503);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { slides: live, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('slides:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, slides: live, updatedAt: doc.updatedAt });
  }

  if (path === 'slides/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('slides:draft');
    return jsonResp({ ok: true });
  }

  /* النشر: كوميت واحد فيه slides.json و index.html اللي اتولد منه، مع أي صور
     جديدة اترفعت من اللوحة. الصفحة نفسها ما بتتغيرش غير بالكوميت ده. */
  if (path === 'slides/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let slides = null;
    if (body && Array.isArray(body.slides)) {
      const v = validateSlides(body.slides);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      slides = v.slides;
    } else {
      const draftDoc = await kvJson(env, 'slides:draft');
      const v = validateSlides(draftDoc && draftDoc.slides ? draftDoc.slides : []);
      if (!v.ok) return jsonResp({ ok: false, error: 'مفيش شرائح في المسودة تنشرها' }, 400);
      slides = v.slides;
    }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const pageRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const pageHtml = await pageRes.text();
    const nextHtml = replaceSlider(pageHtml, slides);
    if (nextHtml === null) return jsonResp({ ok: false, error: 'مش لاقي قسم السلايدر في الصفحة' }, 500);
    /* الصور والكلام بيتنشروا في التخزين الأول: الصفحة بتتولد منهم وقت الطلب،
       فالتغيير بيبان على الموقع في نفس اللحظة. الكوميت مرآة للديبلوي. */
    await writePublished(env, { slides: slides }, { slides: await baseHash(docContent(await assetJson(env, request, '/assets/data/slides.json'))) });
    /* النسخة اللي اترسمت بنجاح هي اللي الموقع بيخدمها لو حصلت مشكلة بعد كده. */
    try { await env.CATALOGUE_KV.put(HOME_LASTGOOD, nextHtml); } catch (e) {}
    const doc = {
      version: 1,
      note: 'شرائح السلايدر اللي فوق في الرئيسية، بالترتيب. الملف ده هو المصدر، و index.html بيتولد منه.',
      updated: new Date().toISOString(),
      slides: slides
    };
    const files = [
      { path: 'assets/data/slides.json', content: JSON.stringify(doc, null, 2) + '\n' },
      { path: 'index.html', content: nextHtml }
    ];
    /* صور اترفعت من اللوحة ولسه في التخزين: بتتحط في الريبو في نفس الكوميت */
    const seen = {};
    for (const sl of slides) {
      for (const p of [sl.img, sl.imgD]) {
        if (!p || seen[p]) continue;
        seen[p] = 1;
        const base = p.split('/').pop();
        if (!/^admin-/.test(base)) continue;
        const buf = await env.CATALOGUE_KV.get('img:' + base, 'arrayBuffer');
        if (!buf) {
          /* الصورة ممكن تكون اتنشرت قبل كده وبقت في الريبو: الكوميت مش محتاجها
             تاني، وما يصحّش إن إعادة النشر تفشل عشان التخزين مابقاش فيه نسخة. */
          if (await assetExists(env, request, p)) continue;
          return jsonResp({ ok: false, error: 'صورة ' + base + ' مش موجودة، ارفعها تاني' }, 400);
        }
        files.push({ path: p, content: new Uint8Array(buf) });
      }
    }
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: السلايدر من اللوحة', files); }
    catch (e) {
      /* الشرائح اتنشرت في التخزين خلاص، فالكوميت هنا مرآة: فشله ما بيوقفش النشر. */
      console.error('slides publish commit failed: ' + String((e && e.message) || e));
      commitError = String((e && e.message) || e);
    }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('slides:draft');
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'slides'), commit: commit, commitError: commitError, slides: slides, publishedAt: doc.updated });
  }

  /* ---- الأسئلة الشائعة ----
     نفس شكل السلايدر: مسودة في التخزين، ونشر بيكتب في الـoverlay اللي الصفحة
     بتتولد منه وقت الطلب، وبعده كوميت مرآة. القراءة بتقرا المنشور الأول عشان
     بعد النشر اللوحة تعرض اللي اتنشر مش اللي في الملف. */
  if (path === 'faq' && method === 'GET') {
    const shipped = await readShippedFaq(env, request);
    const pubItems = await publishedArea(env, 'faq');
    let published = null;
    if (Array.isArray(pubItems)) {
      const pv = validateFaq(pubItems);
      if (pv.ok) published = pv.items;
    }
    const effective = published || shipped;
    const draftDoc = await kvJson(env, 'faq:draft');
    let draft = null;
    if (draftDoc && Array.isArray(draftDoc.items)) {
      const v = validateFaq(draftDoc.items);
      if (v.ok) draft = v.items;
    }
    const differs = !!draft && JSON.stringify(draft) !== JSON.stringify(effective);
    return jsonResp({
      ok: true,
      items: draft || effective,
      shipped: shipped,
      published: published,
      draft: draft,
      hasDraft: !!draft,
      differs: differs,
      max: MAX_FAQ,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'faq/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const v = validateFaq(body.items);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { items: v.items, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('faq:draft', JSON.stringify(doc));
    const shipped = await readShippedFaq(env, request);
    const differs = JSON.stringify(v.items) !== JSON.stringify(shipped);
    return jsonResp({ ok: true, items: v.items, updatedAt: doc.updatedAt, differs: differs });
  }

  /* الرجوع بيرجّع اللي على الموقع فعلاً (المنشور)، مش اللي في الريبو. */
  if (path === 'faq/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const pubItems = await publishedArea(env, 'faq');
    let live = null;
    if (Array.isArray(pubItems)) {
      const pv = validateFaq(pubItems);
      if (pv.ok) live = pv.items;
    }
    const items = live || (await readShippedFaq(env, request));
    const doc = { items: items, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('faq:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, items: items, updatedAt: doc.updatedAt });
  }

  if (path === 'faq/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('faq:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'faq/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) {
      const v = validateFaq(body.items);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      items = v.items;
    } else {
      const draftDoc = await kvJson(env, 'faq:draft');
      const v = validateFaq(draftDoc && draftDoc.items ? draftDoc.items : []);
      if (!v.ok) return jsonResp({ ok: false, error: 'مفيش أسئلة في المسودة تنشرها' }, 400);
      items = v.items;
    }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const pageRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const pageHtml = await pageRes.text();
    const nextHtml = replaceFaq(pageHtml, items);
    if (nextHtml === null) return jsonResp({ ok: false, error: 'مش لاقي قسم الأسئلة في الصفحة' }, 500);
    await writePublished(env, { faq: items }, { faq: await baseHash(docContent(await assetJson(env, request, '/assets/data/faq.json'))) });
    /* المسودة بتتشال بعد النشر، وإلا اللوحة تفضل تقول «فيه مسودة» على حاجة
       هي هي اللي على الموقع. */
    await env.CATALOGUE_KV.delete('faq:draft');
    try { await env.CATALOGUE_KV.put(HOME_LASTGOOD, nextHtml); } catch (e) {}
    const doc = {
      version: 1,
      note: 'أسئلة الصفحة الرئيسية. الكلام ده كلامه هو، بيتعدل من /admin، والصف الفاضي ما بيتحفظش.',
      updated: new Date().toISOString(),
      items: items
    };
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        commit = await commitFiles(env, 'InShield admin: أسئلة الصفحة الرئيسية من اللوحة', [
          { path: 'assets/data/faq.json', content: JSON.stringify(doc, null, 2) + '\n' },
          { path: 'index.html', content: nextHtml }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'gallery'), commit: commit, commitError: commitError, items: items, publishedAt: doc.updated });
  }

  /* ---- الماركات ----
     ٨٤ ماركة، كل واحدة باسم عربي واسم لاتيني، وعلامة في brand-logos.json.
     التعديل هنا: الاسمين، والترتيب، والعلامة. الـid ما بيتغيرش أبداً — المسارات
     وصفحات الموديلات بتشاور عليه، فتغييره بيكسر الموقع. */
  if (path === 'brands' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const shipped = shippedBrands(cat);
    const ids = shipped.map((b) => b.id);
    const pub = await readPublished(env);
    let published = null;
    if (pub && pub.brands) {
      const pv = validateBrands(pub.brands, ids);
      if (pv.ok) published = { names: pv.names, order: pv.order };
    }
    /* العلامات: الأصلية من الملف، والمنشورة فوقها، والمسودة فوق الاتنين. */
    const origMarks = {};
    const logoDoc = await assetJson(env, request, '/assets/data/brand-logos.json');
    for (const id of Object.keys((logoDoc && logoDoc.brands) || {})) {
      const row = logoDoc.brands[id];
      if (row && row.file) origMarks[id] = String(row.file);
    }
    const liveMarks = Object.assign({}, origMarks);
    if (pub && pub.brandMarks) {
      const mv = validateMarks(pub.brandMarks);
      if (mv.ok) for (const id of Object.keys(mv.marks)) if (mv.marks[id]) liveMarks[id] = mv.marks[id];
    }
    const liveRows = shipped.map((b) => ({ id: b.id, ar: b.ar, name: b.name }));
    if (published) applyBrands({ brands: liveRows }, published);
    const draftDoc = await kvJson(env, 'brands:draft');
    let draft = null;
    if (draftDoc) {
      const dv = validateBrands({ names: draftDoc.names, order: draftDoc.order }, ids);
      if (dv.ok) draft = { names: dv.names, order: dv.order };
    }
    const dmv = validateMarks((draftDoc && draftDoc.marks) || {});
    const draftMarks = dmv.ok ? dmv.marks : {};
    const rows = liveRows.map((b) => ({ id: b.id, ar: b.ar, name: b.name }));
    if (draft) applyBrands({ brands: rows }, draft);
    const marks = Object.assign({}, liveMarks);
    for (const id of Object.keys(draftMarks)) {
      if (draftMarks[id] === null) { if (origMarks[id]) marks[id] = origMarks[id]; else delete marks[id]; }
      else marks[id] = draftMarks[id];
    }
    const sig = (r, m) => JSON.stringify({ rows: r, marks: m });
    return jsonResp({
      ok: true,
      rows: rows,
      live: liveRows,
      shipped: shipped,
      marks: marks,
      origMarks: origMarks,
      liveMarks: liveMarks,
      hasDraft: !!draftDoc,
      differs: sig(rows, marks) !== sig(liveRows, liveMarks),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      maxName: MAX_BRAND_NAME,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  /* تشغيل النسخة الاحتياطية بالإيد. نفس اللي الكرون بيعمله، والزرار ده موجود
     عشان تتأكد إنها شغالة من غير ما تستنى ٦ ساعات. */
  /* ---- سجل التعديلات والنسخة الاحتياطية ووضع الصيانة ---- */
  if (path === 'audit' && method === 'GET') {
    const items = await auditList(env);
    items.reverse();
    return jsonResp({ ok: true, items: items.slice(0, 200), count: items.length });
  }
  if (path === 'audit/export' && method === 'GET') {
    const items = await auditList(env);
    items.reverse();
    return new Response(auditCsv(items), { status: 200, headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="inshield-log-' + cairoToday() + '.csv"',
      'cache-control': 'no-store'
    } });
  }
  if (path === 'backup' && method === 'GET') {
    const bundle = await backupBundle(env);
    return new Response(JSON.stringify(bundle, null, 1), { status: 200, headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="inshield-backup-' + cairoToday() + '.json"',
      'cache-control': 'no-store'
    } });
  }
  if (path === 'maintenance' && method === 'GET') {
    const st = await maintenanceGet(env);
    return jsonResp({ ok: true, state: st });
  }
  if (path === 'maintenance' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const st = await maintenanceSet(env, !!(body && body.on), (body && body.msg) || '', (body && body.until) || null);
    MAINT = st;
    return jsonResp({ ok: true, state: st });
  }

  /* ---- أجزاء الموقع: حالة كل جزء في صف واحد ---- */
  if (path === 'parts' && method === 'GET') {
    const list = [
      { id: 'slides', label: 'السلايدر', area: 'slides', path: '/', pub: 'slides/publish', draft: 'slides:draft' },
      { id: 'faq', label: 'الأسئلة الشائعة', area: 'faq', path: '/#faq', pub: 'faq/publish', draft: 'faq:draft' },
      { id: 'gallery', label: 'سابقة الأعمال', area: 'gallery', path: '/work', pub: 'gallery/publish', draft: 'gallery:draft' },
      { id: 'brands', label: 'الماركات', area: 'brands', path: '/brands', pub: 'brands/publish', draft: 'brands:draft' },
      { id: 'reviews', label: 'آراء العملاء', area: 'reviews', path: '/#reviews', pub: 'reviews/publish', draft: 'reviews:draft' },
      { id: 'featured', label: 'الأكثر مبيعاً والكهربا', area: 'featured', path: '/electric', pub: 'featured/publish', draft: 'featured:draft' },
      { id: 'theme', label: 'الألوان', area: 'zina', path: '/', pub: 'theme/publish', draft: 'theme:draft' },
      { id: 'fonts', label: 'الخطوط', area: 'zina', path: '/', pub: 'fonts/publish', draft: 'fonts:draft' },
      { id: 'shape', label: 'شكل الموقع', area: 'zina', path: '/', pub: 'shape/publish', draft: 'shape:draft' },
      { id: 'shipping', label: 'محافظات الشحن', area: 'shipping', path: '/book', pub: 'shipping/publish', draft: 'shipping:draft' },
      { id: 'install', label: 'مناطق التركيب عند البيت', area: 'install', path: '/book', pub: 'install/publish', draft: 'install:draft' },
      { id: 'chrome', label: 'القائمة وروابط الفوتر', area: 'chrome', path: '/', pub: 'chrome/publish', draft: 'chrome:draft' },
      { id: 'notlisted', label: 'فورم «العربية مش موجودة»', area: 'notlisted', path: '/search', pub: 'notlisted/publish', draft: 'notlisted:draft' },
      { id: 'popup', label: 'بوب أب الخصم', area: 'popup', path: '/', pub: 'popup/publish', draft: 'popup:draft' },
      { id: 'occasions', label: 'الزينة — المناسبات', area: 'occasions', path: '/', pub: 'occasions/publish', draft: 'occasions:draft' },
      { id: 'texts', label: 'نصوص الموقع', area: 'texts', path: '/', pub: 'texts/publish', draft: 'texts:draft' },
      { id: 'sitedata', label: 'بيانات الموقع', area: 'sitedata', path: '/', pub: 'site-data/publish', draft: 'site:draft' },
      { id: 'sections', label: 'الأقسام', area: 'settings', path: '/', pub: 'sections/publish', draft: 'sections:draft' },
      { id: 'banners', label: 'البانرات', area: 'banners', path: '/', pub: 'banners/publish', draft: 'banners:draft' },
      { id: 'beforeafter', label: 'قبل/بعد', area: 'beforeafter', path: '/material', pub: 'beforeafter/publish', draft: 'beforeafter:draft' },
      { id: 'screens', label: 'قسم الشاشات والعدادات', area: 'screens', path: '/screens', pub: 'screens/publish', draft: 'screens:draft' },
      { id: 'seo', label: 'السيو', area: 'seo', path: '/', pub: 'seo/publish', draft: 'seo:draft' },
      { id: 'cars', label: 'الكتالوج والموديلات', area: 'cars', path: '/models', pub: 'publish', draft: 'draft:v1' },
      { id: 'prices', label: 'الأسعار', area: 'prices', path: '/models', pub: 'prices/publish', draft: 'prices:draft' }
    ];
    for (const x of list) {
      let d = null;
      try { d = await env.CATALOGUE_KV.get(x.draft); } catch (e) { d = null; }
      x.hasDraft = !!d;
    }
    return jsonResp({ ok: true, parts: list, canPublish: !!env.GITHUB_TOKEN });
  }

  /* ---- السيو وأكواد التتبع ---- */
  if (path === 'seo' && method === 'GET') {
    const live = await seoRead(env);
    const draft = await kvJson(env, partDraftKey('seo'));
    const doc = draft ? cleanSeo(draft) : live;
    return jsonResp({ ok: true, doc: doc, live: live, hasDraft: !!draft,
      differs: !!draft && canonJson(cleanSeo(draft)) !== canonJson(live),
      draftUpdatedAt: (draft && draft.updatedAt) || null });
  }
  if (path === 'seo/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    /* الحفظ بيكتب مسودة: السيو مش بيتغيّر على الموقع غير لما ينشر. */
    const clean = cleanSeo((body && body.doc) || {});
    clean.updated = new Date().toISOString();
    await env.CATALOGUE_KV.put(partDraftKey('seo'), JSON.stringify(clean));
    return jsonResp({ ok: true, doc: clean, hasDraft: true });
  }
  if (path === 'seo/publish' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const draft = await kvJson(env, partDraftKey('seo'));
    if (!draft) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    const doc = await seoSave(env, draft);
    await env.CATALOGUE_KV.delete(partDraftKey('seo'));
    SEO_DOC = doc; TRACK_HOSTS = trackHosts(doc.track);
    auditAdd(env, 'seo/publish', 'نشر السيو من اللوحة');
    return jsonResp({ ok: true, doc: doc, publishedAt: new Date().toISOString() });
  }
  if (path === 'seo/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete(partDraftKey('seo'));
    const live = await seoRead(env);
    return jsonResp({ ok: true, doc: live, hasDraft: false });
  }
  if (path === 'seo/track.js' && method === 'GET') {
    const js = trackJs(SEO_DOC && SEO_DOC.track);
    return new Response(js, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
  }

  /* ---- حقول زيادة على فورم الحجز ---- */
  if (path === 'bookfields' && method === 'GET') {
    const items = await bookFieldsList(env);
    return jsonResp({ ok: true, items: items, count: items.length, onCount: items.filter(function (f) { return f.on !== false; }).length });
  }
  if (path === 'bookfields/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    try {
      const items = await bookFieldsSave(env, (body && body.items) || []);
      return jsonResp({ ok: true, items: items, count: items.length });
    } catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e) }, 400); }
  }

  /* ---- مخزون الرولات ---- */
  if (path === 'rolls' && method === 'GET') {
    const items = await rollsList(env);
    const withLeft = items.map(function (r) {
      const left = Math.max(0, (Number(r.total) || 0) - (Number(r.used) || 0));
      return Object.assign({}, r, { left: Math.round(left * 100) / 100, low: (Number(r.low) || 0) > 0 && left <= Number(r.low) });
    });
    const total = withLeft.reduce(function (a, r) { return a + r.left; }, 0);
    return jsonResp({ ok: true, items: withLeft, count: withLeft.length, leftTotal: Math.round(total * 100) / 100, lowCount: withLeft.filter(function (r) { return r.low; }).length });
  }
  if (path === 'rolls/export' && method === 'GET') {
    const items = await rollsList(env);
    return new Response(rollsCsv(items), { status: 200, headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="inshield-rolls-' + cairoToday() + '.csv"',
      'cache-control': 'no-store'
    } });
  }
  if (path === 'rolls/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    try {
      const rec = await rollsSave(env, (body && body.item) || {}, (body && body.id) || null);
      return jsonResp({ ok: true, item: rec });
    } catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e) }, 400); }
  }
  if (path === 'rolls/use' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    try {
      const rec = await rollsUse(env, (body && body.id) || '', (body && body.meters) || 0);
      return jsonResp({ ok: true, item: rec });
    } catch (e) { return jsonResp({ ok: false, error: String((e && e.message) || e) }, 400); }
  }
  if (path === 'rolls/delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const gone = await rollsDelete(env, (body && body.id) || url.searchParams.get('id'));
    if (!gone) return jsonResp({ ok: false, error: 'الرول مش موجود' }, 404);
    return jsonResp({ ok: true });
  }

  /* ---- الإحصائيات: من عدّادنا ومن سجل الطلبات، من غير أي خدمة برّه ---- */
  if (path === 'stats' && method === 'GET') {
    const days = url.searchParams.get('days') === '30' ? 30 : 7;
    let series = { days: [], opensTotal: 0, tapsTotal: 0 };
    let today = null;
    if (env.VIEWS) {
      const stub = env.VIEWS.get(env.VIEWS.idFromName('v1'));
      try { series = await (await stub.fetch('https://views/days?n=' + days)).json(); } catch (e) {}
      try { today = await (await stub.fetch('https://views/day?d=' + new Date().toISOString().slice(0, 10))).json(); } catch (e) {}
    }
    let orders = [];
    try { orders = await ordersList(env); } catch (e) {}
    const openOrders = orders.filter(function (o) { return (o.status || 'new') === 'new'; }).length;
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const models = ((cat && cat.brands) || []).reduce(function (a, b) { return a + (b.models || []).length; }, 0);
    const pub = await readPublished(env);
    const rows = (series && series.days) || [];
    const sum = function (k) { return rows.reduce(function (a, r) { return a + (Number(r[k]) || 0); }, 0); };
    return jsonResp({
      ok: true,
      days: days,
      opens: sum('opens'),
      taps: sum('taps'),
      today: today ? { opens: today.opens || 0, taps: today.taps || 0, sources: today.sources || null } : null,
      series: rows,
      orders: orders.length,
      ordersNew: openOrders,
      models: models,
      lastPublish: (pub && pub.updatedAt) || null
    });
  }

  /* ---- سجل الطلبات والحجوزات ---- */
  if (path === 'orders' && method === 'GET') {
    let items = [];
    try { items = await ordersList(env); } catch (e) { STORAGE_DOWN = true; return jsonResp({ ok: false, error: '' }, 503); }
    if (STORAGE_DOWN) return jsonResp({ ok: false, error: '' }, 503);
    items.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
    const counts = {};
    ORDER_STATUSES.forEach(function (st) { counts[st.id] = 0; });
    items.forEach(function (r) { const k = String(r.status || 'new'); counts[k] = (counts[k] || 0) + 1; });
    let fields = [];
    try { fields = await bookFieldsList(env); } catch (e) { fields = []; }
    return jsonResp({ ok: true, items: items, count: items.length, counts: counts, statuses: ORDER_STATUSES, services: ORDER_SERVICES, fields: fields });
  }
  if (path === 'orders/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const item = (body && body.item) || {};
    if (!String(item.id || '').trim()) {
      const miss = ['name', 'phone'].filter(function (k) { return !String(item[k] || '').trim(); });
      if (miss.length) return jsonResp({ ok: false, error: 'الاسم والتليفون مطلوبين' }, 400);
    }
    const rec = await ordersSave(env, item, (body && body.id) || item.id);
    return jsonResp({ ok: true, item: rec });
  }
  if (path === 'orders/delete' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const delId = (body && body.id) || url.searchParams.get('id');
    const gone = await ordersDelete(env, delId);
    if (!gone) return jsonResp({ ok: false, error: 'الطلب مش موجود' }, 404);
    /* إشعار الحجز بيتشال مع الطلب: الجرس كان بيفضل فيه إشعارات لحجوزات
       ممسوحة، واللي بيفتح البانل بيدوّر على طلب مش موجود. */
    let notifsGone = 0;
    try { notifsGone = await notifDropRef(env, delId); } catch (e) {}
    return jsonResp({ ok: true, notifs: notifsGone });
  }
  if (path === 'orders/export' && method === 'GET') {
    const items = await ordersList(env);
    items.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
    const csv = ordersCsv(items);
    const name = 'inshield-orders-' + cairoToday() + '.csv';
    return new Response(csv, { status: 200, headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="' + name + '"',
      'cache-control': 'no-store'
    } });
  }

  /* ---- سجل الضمان ---- */
  /* بيانات عملا: بتتخزن في التخزين بس (warranty:v1). مفيش كوميت في الريبو
     العام ومفيش نسخة على فرع backup - الاتنين عامّين. النسخة اللي عنده هي
     الشيت اللي بينزّله من هنا. */
  if (path === 'warranty' && method === 'GET') {
    const items = await warrantyList(env);
    /* قايمة فاضية معناها «مفيش سجلات» بس لو القراءة نجحت. لو التخزين مقفول،
       الرقم صفر بيكدب: العميل مسجّل ومش شايفينه. */
    if (STORAGE_DOWN) return jsonResp({ ok: false, error: '' }, 503);
    /* نفس بيانات الشهادة بتتحسب هنا مرة واحدة، عشان زرار الـPDF في اللوحة
       يبقى عنده كل حاجة جاهزة وقت الضغط - مفيش انتظار جوه الضغطة. */
    /* تثبيت أرقام السجلات القديمة مرة واحدة، على أول قراءة من اللوحة. */
    const numbered = await warrantyNumberOnce(env, items).catch(function () { return null; });
    const withPdf = await Promise.all(items.map(async function (x) {
      /* الرقم بيتعرض في اللوحة زي ما هو على الشهادة: المحفوظ لو موجود،
         وإلا الرقم القديم المحسوب - نفس الرقم اللي اطبع. */
      const num = warrantyNum(x);
      const cert = '/api/cert.pdf?id=' + encodeURIComponent(String(x.id || '')) + '&t=' + (await certToken(env, String(x.id || '')));
      /* لينك الشهادة اللي بيتبعت للعميل: صالح ٢٠ سنة، وبيعرض الشهادة في المتصفح
         من غير تسجيل دخول. الرقم السري جوه اللينك هو اللي بيمنع التخمين. */
      const forever = await certToken(env, String(x.id || ''), Date.now() + 20 * 365 * 864e5);
      /* اللينك بيفتح صفحة الضمان على الموقع برقم الشهادة جاهز — مش صفحة برّه. */
      const view = url.origin + '/warranty?num=' + encodeURIComponent(String(warrantyNum(x) || ''));
      const waPhone = String(x.phone || '').replace(/[^0-9]/g, '').replace(/^0+/, '');
      const waText = 'شهادة ضمان InShield لسيارة ' + String(x.model || '') + ': ' + view;
      /* ٢٠ كود مصر مش ٢: قبل كده الرقم 01000000999 كان بيطلع 21000000999 وده رقم غلط. */
      const wa = waPhone ? 'https://wa.me/20' + waPhone.replace(/^20/, '') + '?text=' + encodeURIComponent(waText) : '';
      try { return Object.assign({}, x, { num: num, cert: cert, certView: view, wa: wa, pdf: warrantyPdfData(x) }); }
      catch (e) { return Object.assign({}, x, { num: num, cert: cert, certView: view, wa: wa }); }
    }));
    /* تسخين الملفات في الخلفية: اللي بيفتح اللوحة بيجهّز ملفات الشهادات
       مرة واحدة، فالتحميل بعد كده ما بيستناش الرسم. */
    if (ctx && ctx.waitUntil) { try { ctx.waitUntil(warmCerts(env, items)); } catch (e) {} }
    /* مبيعات الشهر: تجميع أسعار السجلات على شهر التركيب. السجل اللي ملهوش
       سعر مش بيتحسب في الإجمالي، وبيتعدّ لوحده عشان الرقم ما يبانش أكبر من
       حقيقته. الشهر مأخوذ من تاريخ التركيب (at) بتوقيت القاهرة. */
    const monthsMap = {};
    for (const x of items) {
      const price = Number(x && x.price) > 0 ? Number(x.price) : 0;
      const day = String((x && x.at) || '').slice(0, 10);
      const mk = day ? day.slice(0, 7) : 'غير محدد';
      if (!monthsMap[mk]) monthsMap[mk] = { month: mk, count: 0, sold: 0, total: 0, noPrice: 0 };
      monthsMap[mk].count += 1;
      if (price) { monthsMap[mk].sold += 1; monthsMap[mk].total += price; }
      else monthsMap[mk].noPrice += 1;
    }
    const months = Object.keys(monthsMap).sort().reverse().slice(0, 12).map(function (k) { return monthsMap[k]; });
    return jsonResp({ ok: true, items: withPdf, count: withPdf.length, numbered: numbered, months: months });
  }
  /* شهادة ضمان لسجل واحد: صفحة جاهزة للطباعة/الحفظ PDF، فيها بيانات السجل
     ده بس - الاسم والتليفون واللوحة والعربية والقطع - ومفيش أي حاجة تانية:
     لا ملاحظات داخلية، ولا سجل تاني، ولا أرقام إدارية. */
  if (path === 'warranty/cert' && method === 'GET') {
    const certTok = await certToken(env, String(url.searchParams.get('id') || ''));
    const id = String(url.searchParams.get('id') || '');
    const items = await warrantyList(env);
    const rec = items.filter(function (x) { return String(x.id) === id; })[0];
    if (!rec) return new Response(plainPage('مش موجود', 'السجل مش موجود', ''), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    return new Response(warrantyCertPage(rec, url.origin, certTok), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
  }

  /* الصورة اللي المتصفح رسمها بترجع هنا وتتخزن، واللينك بيخدم الـPDF منها. */
  if (path === 'cert-data' && method === 'GET') {
    const id = String(url.searchParams.get('id') || '');
    const items = await warrantyList(env);
    const rec = items.filter(function (x) { return String(x.id) === id; })[0];
    if (!rec) return jsonResp({ ok: false, error: 'السجل مش موجود' }, 404);
    const num = warrantyNum(rec), left = warrantyLeft(rec);
    const chips = String(rec.pieces == null ? '' : rec.pieces).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
    return jsonResp({ ok: true, token: await certToken(env, id), data: certPdfData(rec, num, '', chips, left) });
  }
  if (path === 'cert-image' && method === 'POST') {
    const id = String(url.searchParams.get('id') || '');
    const items = await warrantyList(env);
    if (!items.some(function (x) { return String(x.id) === id; })) return jsonResp({ ok: false, error: 'السجل مش موجود' }, 404);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const b64 = String((body && body.jpeg) || '');
    if (b64.length < 1000) return jsonResp({ ok: false, error: 'الصورة مش صالحة' }, 400);
    let bytes;
    try { bytes = Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); }); }
    catch (e) { return jsonResp({ ok: false, error: 'الصورة مش صالحة' }, 400); }
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return jsonResp({ ok: false, error: 'الصورة مش JPEG' }, 415);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    await env.CATALOGUE_KV.put('certimg:v1:' + id, bytes);
    return jsonResp({ ok: true, bytes: bytes.length });
  }

  if (path === 'warranty/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const clean = warrantyClean(body && body.item);
    delete clean.num;
    /* اللي لازم فعلاً: مين العميل وإيه عربيته. رقم اللوحة والقطع بيتسابوا
       فاضيين لو مش معروفين - فورم بيرفض سجل عشان خانة مش معروفة بيخلي الناس
       تكتب أي حاجة فيها. */
    const missing = ['name', 'phone', 'model'].filter(function (k) { return !clean[k]; });
    if (missing.length) {
      const AR = { name: 'اسم العميل', phone: 'التليفون', model: 'العربية' };
      return jsonResp({ ok: false, error: 'ناقص: ' + missing.map(function (k) { return AR[k] || k; }).join('، ') + ' — الحقول دي مطلوبة، والباقي اختياري.' }, 400);
    }
    const items = await warrantyList(env);
    const id = String((body && body.id) || '').trim();
    const now = new Date();
    /* تاريخ التركيب: الضمان بيبدأ من يوم الفك، مش من يوم ما حد كتب السجل.
       اللوحة بتبعت اليوم اللي اتركب فيه، ولو مش موجود بناخد اللحظة دي.
       تاريخ في المستقبل أو مش مقروء بيترفض وبنرجع للنهارده. */
    let at = now.toISOString();
    let atGiven = '';
    const atRaw = String((body && body.at) || '').trim();
    if (atRaw) {
      const d = new Date(atRaw);
      if (!isNaN(d.getTime()) && d.getTime() <= now.getTime()) { at = d.toISOString(); atGiven = at; }
    }
    let out = null;
    if (id) {
      const i = items.findIndex(function (x) { return x.id === id; });
      if (i < 0) return jsonResp({ ok: false, error: 'السجل مش موجود' }, 404);
      /* الرقم المحفوظ بيفضل زي ما هو - التعديل مبيغيّرش رقم ضمان اتطبع. */
      items[i] = Object.assign({}, items[i], clean, { updatedAt: at });
      /* تاريخ التركيب بيتغير بس لما اللوحة تبعته. التعديل اللي مش بيلمسه
         بيسيب اليوم اللي اتركب فيه زي ما هو - الضمان بيتحسب منه. */
      if (atGiven) items[i].at = atGiven;
      if (!/^\d{6}$/.test(String(items[i].num || ''))) items[i].num = warrantyNum(items[i]);
      out = items[i];
    } else {
      /* سجل جديد: رقم متسلسل من السجل نفسه، مش من إدخال اليد. */
      const num = await warrantyNextNum(env, items);
      out = Object.assign({ id: 'w' + Date.now().toString(36), at: at, num: num }, clean);
      out.num = num;
      items.unshift(out);
    }
    /* الحفظ لازم يتأكد بقراءة بعده: put من غير تحقق بيرجع «اتحفظ» وهو مش
       محفوظ (حصل وقت مشكلة حد التخزين). لو السجل مش في التخزين بعد الكتابة،
       الرد بيقول خطأ بدل ما اللوحة تطمن على باطل. */
    await env.CATALOGUE_KV.put(WARRANTY_KEY, JSON.stringify({ version: 1, updatedAt: at, items: items }));
    let verified = false;
    try {
      const backRaw = await env.CATALOGUE_KV.get(WARRANTY_KEY);
      const backDoc = backRaw ? JSON.parse(backRaw) : null;
      verified = !!(backDoc && Array.isArray(backDoc.items) && backDoc.items.some(function (x) { return x && x.id === out.id; }));
    } catch (e) { verified = false; }
    if (!verified) {
      return jsonResp({ ok: false, saved: false, error: 'السجل مااتحفظش في التخزين — جرّب تاني، ولو المشكلة كمّلت قولنا. الحفظ مش مضمون.' }, 503);
    }
    /* النسخة الخارجية محاولة في الخلفية: الحفظ رجع ناجح، والسجل في التخزين.
       فشل النسخة مبيترجعش كخطأ - بيرجع بس لما تنجح فعلاً، عشان اللوحة ما
       تعرضش فشل على عملية نجحت. */
    const mirror = await warrantyMirror(env, items).catch(function () { return { ok: false }; });
    return jsonResp({ ok: true, item: out, count: items.length, saved: true, mirror: mirror.ok ? mirror : null });
  }
  if (path === 'warranty/delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String((body && body.id) || '').trim();
    if (!id) return jsonResp({ ok: false, error: 'مفيش سجل محدد' }, 400);
    const items = (await warrantyList(env)).filter(function (x) { return x.id !== id; });
    await env.CATALOGUE_KV.put(WARRANTY_KEY, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: items }));
    const mirror = await warrantyMirror(env, items).catch(function () { return { ok: false }; });
    return jsonResp({ ok: true, count: items.length, mirror: mirror.ok ? mirror : null });
  }
  /* شهادة PDF لسجل واحد من جوّه البانل: بنعمل توكن التحميل هنا ونمرر الطلب
     لنفس المسار اللي الموقع بيستخدمه، فالكاش والتخزين والخطة البديلة كلهم
     شغالين زي ما هما. مفيش نسخة تانية من كود الرسم. */
  if (path === 'warranty/pdf' && method === 'GET') {
    const wid = String(url.searchParams.get('id') || '');
    if (!wid) return new Response('مفيش سجل', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const items = await warrantyList(env);
    if (!items.some(function (x) { return String(x.id) === wid; })) {
      return new Response('السجل مش موجود', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    const tok = await certToken(env, wid);
    const inner = new URL('/api/cert.pdf?id=' + encodeURIComponent(wid) + '&t=' + encodeURIComponent(tok), url.origin);
    try {
      return await certPdfResponse(env, inner, request);
    } catch (e) {
      return new Response('الشهادة مش جاهزة دلوقتي — جرّب تاني بعد لحظة', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '2', 'cache-control': 'no-store' } });
    }
  }

  if (path === 'warranty/export' && method === 'GET') {
    const items = await warrantyList(env);
    const esc = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    const head = ['رقم الضمان', 'التاريخ', 'الاسم', 'التليفون', 'اللوحة', 'العربية', 'سنة الموديل', 'الشاسيه', 'الكيت', 'القطع', 'التركيب عند', 'السعر'].map(esc).join(',');
    const rows = items.map(function (x) {
      return [warrantyNum(x), x.at, x.name, x.phone, x.plate, x.model, x.year, x.vin, x.kit, x.pieces, x.installer, (Number(x.price) > 0 ? Number(x.price) : '')].map(esc).join(',');
    });
    const csv = '\ufeff' + [head].concat(rows).join('\r\n') + '\r\n';
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="inshield-warranty-' + new Date().toISOString().slice(0, 10) + '.csv"',
        'cache-control': 'no-store'
      }
    });
  }

  if (path === 'backup/run' && method === 'POST') {    let body = {};
    try { body = await request.json(); } catch (e) {}
    const st = await runKvBackup(env);
    /* اختبار الرجوع: بناخد الملف اللي اتنسخ من جيت، بنقارنه باللي في التخزين،
       بنكتبه على مفتاح مؤقت، بنقراه، بنقارن، وبنمسحه. النسخة اللي ما اتجربتش
       ما هيش نسخة. */
    let restore = null;
    if (body && body.restore) {
      const key = String(body.restore);
      const repo = GH_REPO;
      const safe = key.replace(/[/:]/g, '_');
      try {
        const raw = await fetch('https://raw.githubusercontent.com/' + repo + '/refs/heads/' + BACKUP_BRANCH + '/backups/' + safe + '.json', { headers: { 'cache-control': 'no-cache' } });
        if (!raw.ok) throw new Error('github raw ' + raw.status);
        const fromBackup = await raw.text();
        const live = await env.CATALOGUE_KV.get(key);
        const scratch = 'restoretest:' + safe;
        await env.CATALOGUE_KV.put(scratch, fromBackup);
        const back = await env.CATALOGUE_KV.get(scratch);
        await env.CATALOGUE_KV.delete(scratch);
        restore = {
          key: key,
          backupBytes: fromBackup.length,
          liveBytes: live ? live.length : 0,
          matchLive: live === fromBackup,
          matchRestored: back === fromBackup,
          scratchRemoved: (await env.CATALOGUE_KV.get(scratch)) === null
        };
      } catch (e) {
        restore = { key: key, error: String((e && e.message) || e) };
      }
    }
    return jsonResp({ ok: !!st.ok, status: st, restore: restore });
  }

  if (path === 'brands/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const ids = shippedBrands(cat).map((b) => b.id);
    const v = validateBrands(body, ids);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    const mv = validateMarks(body.marks || {});
    if (!mv.ok) return jsonResp({ ok: false, error: mv.error }, 400);
    const doc = { names: v.names, order: v.order, marks: mv.marks, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('brands:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, updatedAt: doc.updatedAt });
  }

  /* الرجوع بيرجّع اللي على الموقع فعلاً (المنشور)، مش اللي في الريبو. */
  if (path === 'brands/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const shipped = shippedBrands(cat);
    const ids = shipped.map((b) => b.id);
    const pub = await readPublished(env);
    let names = {}, order = [];
    if (pub && pub.brands) {
      const pv = validateBrands(pub.brands, ids);
      if (pv.ok) { names = pv.names; order = pv.order; }
    }
    const marks = {};
    if (pub && pub.brandMarks) {
      const mv = validateMarks(pub.brandMarks);
      if (mv.ok) Object.assign(marks, mv.marks);
    }
    const doc = { names: names, order: order, marks: marks, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('brands:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, updatedAt: doc.updatedAt });
  }

  if (path === 'brands/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('brands:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'brands/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let src = body;
    if (!src || (!src.names && !Array.isArray(src.order))) {
      src = (await kvJson(env, 'brands:draft')) || {};
      if (!src.names && !src.order) return jsonResp({ ok: false, error: 'مفيش تعديلات في المسودة تنشرها' }, 400);
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const shipped = shippedBrands(cat);
    const ids = shipped.map((b) => b.id);
    const v = validateBrands(src, ids);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    const mv = validateMarks(src.marks || {});
    if (!mv.ok) return jsonResp({ ok: false, error: mv.error }, 400);
    /* بنخزّن التعديل بس: العلامة اللي هي هي الأصلية ما بتتخزنش، عشان الملف
       يفضل هو المصدر لو الماركة رجعت لأصلها. */
    const origMarks = {};
    const logoDoc = await assetJson(env, request, '/assets/data/brand-logos.json');
    for (const id of Object.keys((logoDoc && logoDoc.brands) || {})) {
      const row = logoDoc.brands[id];
      if (row && row.file) origMarks[id] = String(row.file);
    }
    const marks = {};
    for (const id of Object.keys(mv.marks)) {
      const file = mv.marks[id];
      if (file && file !== origMarks[id]) marks[id] = file;
    }
    /* مش بنكتب على الموقع غير بعد ما الكوميت ينجح: تعديل شغّال على الموقع
       ومش محفوظ في الريبو كان بيضيع مع أول ديبلوي. لو الكوميت فشل، مفيش
       حاجة بتتغيّر، واللوحة بتقول للمستخدم إن الحفظ فشل. */

    /* النشر بيكتب الـoverlay، وبيكوميت ملف الأسماء بس — ومش بيلمس الكتالوج خالص.
       قبل كده كان بياخد نسخة الموقع من mergedCatalogue — يعني بعد stripSourceFields —
       ويكتبها فوق assets/data/catalogue.json في الريبو. كل نشرة كانت بتمسح:
       sheet من 630 موديل، وsheet من صفوف الكيت، وsource.generated_from
       وsource.join_key (provenance الملف كله). اللي في جيت هو اللي حد كتبه
       بإيده، والنشر ما بيلمسوش.
       الملف اللي بيتكتب هنا بيحمل الأسماء والترتيب وبس، فمستحيل يضيّع حقل
       لأنه أصلاً مش شايل حقل. وهو كمان النسخة اللي الموقع بيرجع لها لو
       التخزين اتمسح: applyPublished بتقراه لو الـoverlay مفيهوش ماركات. */
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        const namesDoc = {
          version: 1,
          updated: new Date().toISOString(),
          note: 'أسماء الماركات وترتيبها من اللوحة. أسماء وترتيب وبس — الكتالوج نفسه ما بيتكتبش من هنا.',
          names: v.names,
          order: v.order
        };
        commit = await commitFiles(env, 'InShield admin: أسماء الماركات وترتيبها من اللوحة', [
          { path: 'assets/data/brand-names.json', content: JSON.stringify(namesDoc, null, 2) + '\n' }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    /* لو الحفظ في جيت فشل، النشر بيكمل على الموقع (التعديل بيتخزن في التخزين)
       واللوحة بتقول للمستخدم إن النسخة الاحتياطية في جيت لسه. الحجب الكامل
       كان بيوقف شغل المحل على مشكلة توكن. */
    await writePublished(env, { brands: { names: v.names, order: v.order }, brandMarks: marks });
    await env.CATALOGUE_KV.delete('brands:draft');
    const pubNow = await readPublished(env);
    return jsonResp({
      ok: true,
      publishedAt: (pubNow && pubNow.updatedAt) || new Date().toISOString(),
      rows: v.order.length,
      names: Object.keys(v.names).length,
      marks: Object.keys(marks).length,
      commit: commit,
      commitError: commitError
    });
  }

  /* ---- سابقة الأعمال ---- */
  if (path === 'gallery' && method === 'GET') {
    const shippedDoc = await assetJson(env, request, '/assets/data/gallery.json');
    const shipped = (shippedDoc && shippedDoc.items) || [];
    const pubDoc = await publishedArea(env, 'gallery');
    let published = null;
    if (pubDoc && Array.isArray(pubDoc.items)) {
      const pv = validateItems(pubDoc.items);
      if (pv.ok) published = pv.items;
    }
    /* اللي على الموقع فعلاً: المنشور من اللوحة، وإلا الملف. */
    const effective = published || shipped;
    const draftDoc = await kvJson(env, 'gallery:draft');
    let draft = null;
    if (draftDoc && draftDoc.items) {
      const v = validateItems(draftDoc.items);
      if (v.ok) draft = v.items;
    }
    return jsonResp({
      ok: true,
      items: draft || effective,
      shipped: shipped,
      published: published,
      publishedAt: (pubDoc && pubDoc.updated) || null,
      hasDraft: !!draft,
      differs: !!draft && JSON.stringify(draft) !== JSON.stringify(effective),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      max: MAX_ITEMS,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'gallery/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const v = validateItems(body.items);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { items: v.items, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('gallery:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, items: v.items, updatedAt: doc.updatedAt });
  }

  if (path === 'gallery/reset' && method === 'POST') {
    const doc0 = await assetJson(env, request, '/assets/data/gallery.json');
    const shipped = (doc0 && doc0.items) || [];
    const pubDoc = await publishedArea(env, 'gallery');
    const pv = pubDoc && Array.isArray(pubDoc.items) ? validateItems(pubDoc.items) : { ok: false };
    /* «رجّع المنشور» يعني اللي على الموقع، مش اللي في الريبو. */
    const live = pv.ok ? pv.items : shipped;
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { items: live, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('gallery:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, items: live, updatedAt: doc.updatedAt });
  }

  if (path === 'gallery/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('gallery:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'gallery/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) {
      const v = validateItems(body.items);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      items = v.items;
    } else {
      const draftDoc = await kvJson(env, 'gallery:draft');
      const v = validateItems(draftDoc && draftDoc.items ? draftDoc.items : []);
      if (!v.ok) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
      items = v.items;
    }
    const doc = {
      version: 1,
      note: 'سابقة الأعمال. الملف ده هو المصدر الوحيد: اللوحة (/admin) بتكتبه، والموقع بيرسم الشبكة منه. الشيت اتشال، مفيش كاتب تاني.',
      updated: new Date().toISOString(),
      items: items
    };
    const files = [{ path: 'assets/data/gallery.json', content: JSON.stringify(doc, null, 2) + '\n' }];
    const seen = {};
    for (const it of items) {
      for (const p of [it.src, it.poster]) {
        if (!p || seen[p] || !/^assets\//.test(p)) continue;
        seen[p] = 1;
        const base = p.split('/').pop();
        if (!/^admin-/.test(base)) continue;
        const buf = await env.CATALOGUE_KV.get('img:' + base, 'arrayBuffer');
        if (!buf) return jsonResp({ ok: false, error: 'ملف ' + base + ' مش موجود، ارفعه تاني' }, 400);
        files.push({ path: p, content: new Uint8Array(buf) });
      }
    }
    /* النشر في التخزين الأول: الموقع بيقرا gallery.json من العامل، فالتغيير
       بيبان من غير كوميت. الكوميت بقى مرآة بتتحاول بعده. */
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* الملف اللي في الريبو وقت النشر: البصمة بتسجّل الحالة اللي الكوميت المفروض
       يوصلها، فاللوحة تعرف تقول إن في تعديل لسه ما وصلش للريبو. لازم يتقرا هنا،
       جوه نفس البلوك — اللي في قراءة السابقة كان في سكوب تاني وبيوقع بخطأ. */
    const shippedDoc = await assetJson(env, request, '/assets/data/gallery.json');
    await writePublished(env, { gallery: doc }, { gallery: await baseHash(docContent(shippedDoc)) });
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: سابقة الأعمال من اللوحة', files); }
    catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('gallery:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, items: items, publishedAt: doc.updated });
  }

  /* ---- العربيات: قطع الكيت وصورة الصالون ---- */
  /* الكتالوج كله في نداء واحد: الصفوف اللي الموقع بيعرضها، بحالتها وسعرها.
     اللوحة بتعرضه وبتبحث فيه محلياً، عشان البحث يبقى فوري على ٦٧٥ موديل. */
  if (path === 'catalogue' && method === 'GET') {
    const cat = await publishedCatalogueDoc(env, request);
    const hidden = await readHidden(env);
    const prices = await readPrices(env);
    const rows = [];
    for (const b of (cat.brands || [])) {
      for (const m of (b.models || [])) {
        if (!m || !m.id) continue;
        rows.push({
          id: m.id,
          handle: m.handle || '',
          brand: b.name || b.id || '',
          brandAr: b.ar || '',
          name: m.name || '',
          ar: m.ar || '',
          years: (m.years && m.years[0]) ? String(m.years[0][0]) + '-' + String(m.years[0][1]) : '',
          plate: m.status === 'has_diagram',
          hidden: !!hidden[m.id],
          price: (prices.handles || {})[m.handle || ''] || null
        });
      }
    }
    return jsonResp({ ok: true, total: rows.length, hiddenCount: Object.keys(hidden).length, allOff: !!prices.allOff, rows: rows });
  }
  if (path === 'catalogue/hide' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String((body && body.id) || '').trim();
    if (!id) return jsonResp({ ok: false, error: 'مفيش موديل' }, 400);
    const ids = await readHidden(env);
    if (body && body.hidden) ids[id] = true; else delete ids[id];
    await env.CATALOGUE_KV.put('hidden:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), ids: ids }));
    return jsonResp({ ok: true, hidden: !!(body && body.hidden), count: Object.keys(ids).length });
  }

  if (path === 'cars/rows' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    let rows = rowsForPicker(cat);
    if (q) {
      rows = rows.filter((r) => (r.id + ' ' + r.handle + ' ' + r.name + ' ' + r.ar + ' ' + r.brand + ' ' + r.brandAr).toLowerCase().indexOf(q) !== -1);
    }
    const total = rows.length;
    return jsonResp({ ok: true, total: total, rows: rows.slice(0, 40) });
  }

  if (path === 'cars/pieces' && method === 'GET') {
    const cat = await publishedCatalogueDoc(env, request);
    const hit = findModel(cat, String(url.searchParams.get('id') || ''));
    if (!hit) return jsonResp({ ok: false, error: 'العربية مش موجودة' }, 404);
    const draftDoc = await kvJson(env, 'pieces:draft');
    const draft = draftDoc && draftDoc.items ? draftDoc.items.filter((x) => x.id === hit.model.id)[0] : null;
    return jsonResp({
      ok: true,
      id: hit.model.id,
      brand: hit.brand.ar || hit.brand.name,
      ar: hit.model.ar,
      handle: hit.model.handle || '',
      pieces: draft ? draft.pieces : piecesOf(hit.model),
      saved: piecesOf(hit.model),
      fromDraft: !!draft,
      editedAt: hit.model.piecesEditedAt || null
    });
  }

  /* ملف رسمة الكيت: بنستقبل الملف وبنحفظه مع العربية، وبنقول الحقيقة: الملف وصل
     والبلاطة بتتجهز. مفيش هنا تركيب تلقائي للرسمة - الكومبوزر مش شغال على
     السيرفر، ولازم حد ياخد الملف ويعمل البلاطة. الرسالة بتقول كده بالنص. */
  if (path === 'sheet' && method === 'GET') {
    const id = String(url.searchParams.get('id') || '');
    if (!id) return jsonResp({ ok: false, error: 'مفيش عربية' }, 400);
    const doc = await kvJson(env, 'sheet:' + id);
    return jsonResp({ ok: true, sheet: doc || null });
  }
  if (path === 'sheet' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String((body && body.id) || '').trim();
    const filename = String((body && body.filename) || '').replace(/[^\w.\- ]/g, '').slice(0, 120);
    const data = String((body && body.data) || '');
    if (!id) return jsonResp({ ok: false, error: 'اختار العربية الأول' }, 400);
    if (!filename) return jsonResp({ ok: false, error: 'اختار ملف الشيت' }, 400);
    if (!data) return jsonResp({ ok: false, error: 'الملف فاضي' }, 400);
    const bytes = Math.floor(data.length * 3 / 4);
    if (bytes > 8 * 1024 * 1024) return jsonResp({ ok: false, error: 'الملف أكبر من ٨ ميجا. صغّره وارفع تاني.' }, 413);
    const doc = { id: id, filename: filename, bytes: bytes, at: new Date().toISOString(), receivedBy: session.user.user };
    await env.CATALOGUE_KV.put('sheet:' + id, JSON.stringify(doc));
    await env.CATALOGUE_KV.put('sheetfile:' + id, data);
    return jsonResp({ ok: true, sheet: doc, message: 'الشيت وصل — البلاطة بتتجهز' });
  }

  if (path === 'cars/pieces/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String(body.id || '');
    const v = validatePieces(body.pieces);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = (await kvJson(env, 'pieces:draft')) || { items: [] };
    doc.items = (doc.items || []).filter((x) => x.id !== id);
    doc.items.push({ id: id, pieces: v.pieces });
    doc.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('pieces:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, id: id, pieces: v.pieces, updatedAt: doc.updatedAt });
  }

  if (path === 'cars/pieces/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) {
      items = body.items;
    } else {
      const doc = await kvJson(env, 'pieces:draft');
      items = (doc && doc.items) || [];
    }
    if (!items.length) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    for (const it of items) {
      const v = validatePieces(it.pieces);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      it.pieces = v.pieces;
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const when = new Date().toISOString();
    const done = [];
    const map = {}, whenMap = {};
    for (const it of items) {
      const hit = cat ? findModel(cat, String(it.id || '')) : null;
      if (!hit) return jsonResp({ ok: false, error: 'عربية مش موجودة: ' + it.id }, 400);
      map[hit.model.id] = it.pieces;
      whenMap[hit.model.id] = when;
      done.push({ id: hit.model.id, ar: hit.model.ar, pieces: it.pieces.length });
    }
    /* القطع بتتنشر في التخزين الأول، والموقع بيدمجها وقت الطلب. الكوميت مرآة. */
    const prevPub = await readPublished(env);
    /* بصمة قيمة الريبو لكل صف بنعدّله، عشان نعرف بعدين هل حد غيّر الصف ده في
       الريبو. من غيرها التعديل بيكسب في صمت ويغطي على شغل جديد. */
    const baseMap = {};
    for (const it of items) {
      const hit = cat ? findModel(cat, String(it.id || '')) : null;
      if (hit) baseMap['pieces:' + hit.model.id] = await baseHash(hit.model.pieces);
    }
    await writePublished(env, {
      pieces: Object.assign({}, prevPub.pieces || {}, map),
      piecesWhen: Object.assign({}, prevPub.piecesWhen || {}, whenMap)
    }, baseMap);
    let commit = null, commitError = null;
    try {
      const raw = await readRepoFile(env, 'assets/data/catalogue.json');
      if (!raw) throw new Error('الكتالوج مش موجود في الريبو');
      const repoCat = JSON.parse(raw);
      for (const it of items) {
        const hit = findModel(repoCat, String(it.id || ''));
        if (hit) writePieces(hit.model, it.pieces, when);
      }
      commit = await commitFiles(env, 'InShield admin: قطع الكيت من اللوحة (' + done.length + ')', [
        { path: 'assets/data/catalogue.json', content: JSON.stringify(repoCat, null, 1) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('pieces:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, rows: done, publishedAt: when });
  }

  if (path === 'cars/photo' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const hit = findModel(cat, String(url.searchParams.get('id') || ''));
    if (!hit) return jsonResp({ ok: false, error: 'العربية مش موجودة' }, 404);
    const draftDoc = await kvJson(env, 'photo:draft');
    const draft = draftDoc && draftDoc.items ? draftDoc.items.filter((x) => x.id === hit.model.id)[0] : null;
    return jsonResp({
      ok: true, id: hit.model.id, brand: hit.brand.ar || hit.brand.name, ar: hit.model.ar,
      interior: hit.model.interior || '',
      draft: draft || null
    });
  }

  if (path === 'cars/photo/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String(body.id || '');
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const clear = !!body.clear;
    const file = String(body.file || '').trim();
    if (!clear && !/^assets\/img\/interiors\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(file)) {
      return jsonResp({ ok: false, error: 'الصورة لازم تكون تحت assets/img/interiors/' }, 400);
    }
    const doc = (await kvJson(env, 'photo:draft')) || { items: [] };
    doc.items = (doc.items || []).filter((x) => x.id !== id);
    doc.items.push({ id: id, clear: clear, file: clear ? '' : file });
    doc.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('photo:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, id: id, clear: clear, file: clear ? '' : file, updatedAt: doc.updatedAt });
  }

  if (path === 'cars/photo/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) items = body.items;
    else {
      const doc = await kvJson(env, 'photo:draft');
      items = (doc && doc.items) || [];
    }
    if (!items.length) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* بنقرا الكتالوج المنشور مش الملف: عربية اتنشرت من اللوحة لازم تتلاقى هنا كمان. */
    const cat = await publishedCatalogueDoc(env, request);
    const when = new Date().toISOString();
    const photos = {};
    const done = [];
    const files = [];
    for (const it of items) {
      const hit = findModel(cat, String(it.id || ''));
      if (!hit) return jsonResp({ ok: false, error: 'عربية مش موجودة: ' + it.id }, 400);
      if (it.revert) { done.push({ id: hit.model.id, ar: hit.model.ar, revert: true }); continue; }
      if (it.clear) {
        const cur = String(hit.model.interior || '').split('?')[0];
        if (cur) {
          let shared = false;
          for (const b of cat.brands || []) for (const m of b.models || []) {
            if (m.id !== hit.model.id && String(m.interior || '').split('?')[0] === cur) shared = true;
          }
          if (shared) return jsonResp({ ok: false, error: 'الصورة دي مستعملة في عربية تانية، مش هشيلها' }, 400);
          files.push({ path: cur, content: null });
        }
        photos[hit.model.id] = null;
        done.push({ id: hit.model.id, ar: hit.model.ar, clear: true });
      } else {
        const file = String(it.file || '').trim();
        if (!/^assets\/img\/interiors\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(file)) {
          return jsonResp({ ok: false, error: 'صورة مش مظبوطة: ' + file }, 400);
        }
        const base = file.split('/').pop();
        const buf = await env.CATALOGUE_KV.get('img:' + base, 'arrayBuffer');
        if (!buf) {
          if (await assetExists(env, request, p)) continue;
          return jsonResp({ ok: false, error: 'صورة ' + base + ' مش موجودة، ارفعها تاني' }, 400);
        }
        files.push({ path: file, content: new Uint8Array(buf) });
        photos[hit.model.id] = it.crop ? { file: file, crop: it.crop } : file;
        done.push({ id: hit.model.id, ar: hit.model.ar, file: file });
      }
    }
    /* الصورة بتتنشر في التخزين الأول: الموقع بيقراها من هناك في نفس اللحظة،
       والسطر في group-admin.json والكوميت مرآة للديبلوي اللي بعد كده. */
    const cur = await readPublished(env);
    const mergedPhotos = Object.assign({}, (cur && cur.photos) || {}, photos);
    /* «رجّع نسخة الريبو»: بنشيل التعديل من التخزين خالص، فالكتالوج اللي في الريبو
       هو اللي يظهر. ده غير «شيل» اللي معناه العربية من غير صورة. */
    const reverts = items.filter(function (it) { return it && it.revert; }).map(function (it) { return String(it.id || ''); });
    for (const rid of reverts) delete mergedPhotos[rid];
    const photoBase = {};
    for (const id of Object.keys(photos)) {
      const hit = cat ? findModel(cat, id) : null;
      photoBase['photos:' + id] = await baseHash(hit ? hit.model.interior : null);
    }
    await writePublished(env, { photos: mergedPhotos }, photoBase);
    let commit = null, commitError = null;
    try {
      let ledgerRaw = null;
      try { ledgerRaw = await readRepoFile(env, PHOTO_LEDGER); } catch (e) { ledgerRaw = null; }
      const ledger = readLedger(ledgerRaw);
      for (const it of items) {
        if (it.revert) continue;   /* الرجوع للريبو مش تغيير في الليدجر */
        if (it.clear) removeFromLedger(ledger, String(it.id || ''));
        else upsertLedger(ledger, photoEntry(String(it.id || ''), String(it.file || '').trim(), when));
      }
      files.push({ path: PHOTO_LEDGER, content: JSON.stringify(ledger, null, 2) + '\n' });
      commit = await commitFiles(env, 'InShield admin: صور صالون من اللوحة (' + done.length + ')', files);
    } catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('photo:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, rows: done, publishedAt: when });
  }

  /* ---- أقسام الرئيسية ---- */
  if (path === 'home' && method === 'GET') {
    const doc = await kvJson(env, HOME_KEY);
    const base = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const baseHtml = await base.text();
    /* الحقول الشغالة دلوقتي هي اللي في الملف، والقايمة بتكتب فوقها. */
    const shipped = {};
    try {
      const m = /<section[^>]*id="material"[^>]*>([\s\S]*?)<\/section>/.exec(baseHtml);
      const body = (m && m[1]) || '';
      const h2 = (/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(body) || [])[1] || '';
      const pp = (/<p[^>]*>([\s\S]*?)<\/p>/.exec(body) || [])[1] || '';
      const more = (/<a[^>]*class="[^"]*spec-more[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(body) || [])[1] || '';
      shipped.material = { fields: { h2: { ar: h2.trim(), en: h2.trim() }, p: { ar: pp.trim(), en: pp.trim() }, more: { ar: more.trim(), en: more.trim() } } };
    } catch (e) { shipped.material = { fields: {} }; }
    return jsonResp({
      ok: true,
      sections: (doc && doc.sections) || {},
      shipped: shipped,
      onList: HOME_KINDS ? Object.keys(HOME_KINDS) : [],
      updatedAt: (doc && doc.updatedAt) || null,
      hasDraft: false
    });
  }

  if (path === 'home/health' && method === 'GET') {
    const log = (await kvJson(env, HOME_LOG)) || { events: [] };
    const doc = await kvJson(env, HOME_KEY);
    return jsonResp({ ok: true, fallbacks: Array.isArray(log.events) ? log.events : [], sections: doc ? Object.keys(doc.sections || {}) : [], updatedAt: (doc && doc.updatedAt) || null });
  }

  if (path === 'home/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const sections = body && body.sections;
    if (!sections || typeof sections !== 'object') return jsonResp({ ok: false, error: 'مفيش أقسام تنشرها' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* بنجرّب نرسم الصفحة قبل ما نحفظ أي حاجة: قايمة غلط ما توصلش للموقع أصلاً. */
    const baseRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const baseHtml = await baseRes.text();
    let rendered = null;
    try { rendered = renderHomeFromList(baseHtml, { sections: sections }); }
    catch (e) { return jsonResp({ ok: false, error: 'القايمة فيها حاجة غلط: ' + String((e && e.message) || e) }, 400); }
    const doc = { version: 1, updatedAt: new Date().toISOString(), sections: sections };
    await env.CATALOGUE_KV.put(HOME_KEY, JSON.stringify(doc));
    /* النسخة اللي اترسمت بنجاح هي اللي الموقع بيخدمها لو حصلت مشكلة بعد كده. */
    await env.CATALOGUE_KV.put(HOME_LASTGOOD, rendered);
    let commit = null, commitError = null;
    try {
      commit = await commitFiles(env, 'InShield admin: أقسام الرئيسية من اللوحة', [
        { path: 'assets/data/home.json', content: JSON.stringify(doc, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    return jsonResp({ ok: true, commit: commit, commitError: commitError, sections: Object.keys(sections), publishedAt: doc.updatedAt });
  }

  /* ---- التقييمات ---- */
  if (path === 'reviews' && method === 'GET') {
    const rj = (await assetJson(env, request, '/assets/data/reviews.json')) || {};
    const gj = (await assetJson(env, request, '/assets/data/google-reviews.json')) || {};
    const shipped = {
      aggregate: { rating: rj.rating, count: rj.count, listing: rj.listing || gj.listing || '', url: rj.url || '', readAt: rj.readAt || '' },
      cards: (gj.reviews || []).map((c) => ({ id: c.id || '', name: c.name || '', rating: c.rating, date: c.date || '', text: c.text == null ? '' : c.text }))
    };
    /* الأرقام والكروت المنشورين من اللوحة بتيجوا من التخزين، وإلا ملفات الريبو. */
    const pubRev = await publishedArea(env, 'reviews');
    const published = pubRev && pubRev.rating !== undefined
      ? { rating: pubRev.rating, count: pubRev.count, listing: pubRev.listing || shipped.aggregate.listing, url: pubRev.url || '', readAt: pubRev.readAt || '' }
      : null;
    const pubG = await publishedArea(env, 'googleReviews');
    const pubCards = pubG && Array.isArray(pubG.reviews)
      ? pubG.reviews.map((c) => ({ id: c.id || '', name: c.name || '', rating: c.rating, date: c.date || '', text: c.text == null ? '' : c.text }))
      : null;
    const effective = { aggregate: published || shipped.aggregate, cards: pubCards || shipped.cards };
    const draftDoc = await kvJson(env, 'reviews:draft');
    const draft = draftDoc && draftDoc.aggregate ? draftDoc : null;
    return jsonResp({
      ok: true,
      aggregate: draft ? draft.aggregate : effective.aggregate,
      cards: draft ? draft.cards : effective.cards,
      shipped: shipped,
      published: published,
      hasDraft: !!draft,
      differs: !!draft && JSON.stringify({ a: draft.aggregate, c: draft.cards }) !== JSON.stringify({ a: effective.aggregate, c: effective.cards }),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      reviewUrl: gj.url || '',
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'reviews/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const av = validateAggregate(body.aggregate);
    if (!av.ok) return jsonResp({ ok: false, error: av.error }, 400);
    const cv = validateCards(body.cards);
    if (!cv.ok) return jsonResp({ ok: false, error: cv.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { aggregate: av.aggregate, cards: cv.cards, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('reviews:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, aggregate: doc.aggregate, cards: doc.cards, updatedAt: doc.updatedAt });
  }

  if (path === 'reviews/reset' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('reviews:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'reviews/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('reviews:draft');
    return jsonResp({ ok: true });
  }

  /* ملفين، كوميت واحد: لو أي كتابة فشلت، مفيش حاجة بتتنشر. */
  if (path === 'reviews/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let aggregate = null, cards = null;
    if (body && body.aggregate) {
      const av = validateAggregate(body.aggregate);
      if (!av.ok) return jsonResp({ ok: false, error: av.error }, 400);
      const cv = validateCards(body.cards);
      if (!cv.ok) return jsonResp({ ok: false, error: cv.error }, 400);
      aggregate = av.aggregate; cards = cv.cards;
    } else {
      const doc = await kvJson(env, 'reviews:draft');
      if (!doc || !doc.aggregate) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
      aggregate = doc.aggregate; cards = doc.cards;
    }
    if (!aggregate.readAt) aggregate.readAt = new Date().toISOString().slice(0, 10);
    let prevR = null, prevG = null;
    try {
      const rawR = await readRepoFile(env, 'assets/data/reviews.json');
      const rawG = await readRepoFile(env, 'assets/data/google-reviews.json');
      prevR = rawR ? JSON.parse(rawR) : null;
      prevG = rawG ? JSON.parse(rawG) : null;
    } catch (e) {
      return jsonResp({ ok: false, error: 'مش عارف أقرا ملفات التقييمات من الريبو' }, 502);
    }
    const built = buildFiles(aggregate, cards, prevR, prevG);
    const files = [
      { path: 'assets/data/reviews.json', content: JSON.stringify(built.reviewsJson, null, 2) + '\n' },
      { path: 'assets/data/google-reviews.json', content: JSON.stringify(built.googleJson, null, 2) + '\n' }
    ];
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* الكروت بتتحفظ في التخزين زي الأرقام. قبل كده كانت بتروح للريبو بس،
       والكوميت بيفشل من غير توكن، فكان العميل بيعدّل كارت ويضغط انشر وما
       بيحصلش حاجة ولا بيشوف خطأ — الأرقام بس اللي كانت بتتغير. */
    await writePublished(env, { reviews: built.reviewsJson, googleReviews: built.googleJson }, {
      reviews: await baseHash(docContent(await assetJson(env, request, '/assets/data/reviews.json'))),
      googleReviews: await baseHash(docContent(await assetJson(env, request, '/assets/data/google-reviews.json')))
    });
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: التقييمات من اللوحة', files); }
    catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('reviews:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, aggregate: aggregate, cards: cards.length, publishedAt: new Date().toISOString() });
  }

  /* ---- الأكثر مبيعاً وقسم الكهربا ---- */
  if (path === 'featured' && method === 'GET') {
    const cat = (await publishedCatalogueDoc(env, request)) || {};
    const shipped = {
      featured: (cat.featured || []).slice(),
      title: Object.assign({ ar: 'الأكثر مبيعاً', en: 'Best sellers' }, cat.featuredTitle || {}),
      electric: ((cat.electric && cat.electric.models) || []).slice()
    };
    const draftDoc = await kvJson(env, 'featured:draft');
    const draft = draftDoc && draftDoc.featured ? draftDoc : null;
    const rows = rowsForPicker(cat);
    const byKey = {};
    rows.forEach((r) => { byKey[r.brandId + '/' + r.id] = r; });
    const label = (k) => {
      const r = byKey[k];
      return r ? { key: k, ar: r.ar || r.name, known: true } : { key: k, ar: k, known: false };
    };
    return jsonResp({
      ok: true,
      featured: (draft ? draft.featured : shipped.featured).map(label),
      title: draft ? draft.title : shipped.title,
      electric: (draft ? draft.electric : shipped.electric).map(label),
      shipped: { featured: shipped.featured, title: shipped.title, electric: shipped.electric },
      hasDraft: !!draft,
      differs: !!draft && JSON.stringify({ f: draft.featured, t: draft.title, e: draft.electric }) !== JSON.stringify({ f: shipped.featured, t: shipped.title, e: shipped.electric }),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'featured/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const fv = validateKeys(body.featured, 'الأكثر مبيعاً', 40);
    if (!fv.ok) return jsonResp({ ok: false, error: fv.error }, 400);
    const ev = validateKeys(body.electric, 'قسم الكهربا', 200);
    if (!ev.ok) return jsonResp({ ok: false, error: ev.error }, 400);
    const title = { ar: String((body.title && body.title.ar) || '').trim(), en: String((body.title && body.title.en) || '').trim() };
    if (!title.ar) return jsonResp({ ok: false, error: 'عنوان الشريط بالعربي مطلوب' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { featured: fv.keys, electric: ev.keys, title: title, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('featured:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, featured: doc.featured, electric: doc.electric, title: title, updatedAt: doc.updatedAt });
  }

  if (path === 'featured/reset' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('featured:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'featured/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('featured:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'featured/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let payload = null;
    if (body && Array.isArray(body.featured)) {
      const fv = validateKeys(body.featured, 'الأكثر مبيعاً', 40);
      if (!fv.ok) return jsonResp({ ok: false, error: fv.error }, 400);
      const ev = validateKeys(body.electric, 'قسم الكهربا', 200);
      if (!ev.ok) return jsonResp({ ok: false, error: ev.error }, 400);
      const title = { ar: String((body.title && body.title.ar) || '').trim(), en: String((body.title && body.title.en) || '').trim() };
      if (!title.ar) return jsonResp({ ok: false, error: 'عنوان الشريط بالعربي مطلوب' }, 400);
      payload = { featured: fv.keys, electric: ev.keys, title: title };
    } else {
      const doc = await kvJson(env, 'featured:draft');
      if (!doc || !doc.featured) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
      payload = doc;
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    /* كل مفتاح لازم يكون لعربية موجودة، وإلا الصف بيتشال من غير ما حد ياخد باله.
       اللي موجود باسم تاني بنلاقيه، واللي مش موجود خالص بنسميه بالعربي ونقول له يشيله. */
    const rows = rowsForPicker(cat);
    const known = {};
    rows.forEach((r) => { known[r.brandId + '/' + r.id] = 1; });
    const unknownOf = (keys) => keys.filter((k) => !known[k]).map((k) => ({ key: k, label: stripKeyLabel(rows, k) }));
    const fUnknown = unknownOf(payload.featured);
    const eUnknown = unknownOf(payload.electric);
    const bad = [];
    if (fUnknown.length) bad.push('الأكثر مبيعاً: ' + fUnknown.map((x) => x.label).join('، '));
    if (eUnknown.length) bad.push('قسم الكهربا: ' + eUnknown.map((x) => x.label).join('، '));
    if (bad.length) {
      return jsonResp({
        ok: false,
        error: 'فيه عربيات مش في الكتالوج: ' + bad.join(' — ') + '. دوس «شيل» على الصف اللي عليه علامة «مش في الكتالوج» وابعت تاني.',
        unknown: fUnknown.concat(eUnknown)
      }, 400);
    }
    const when = new Date().toISOString();
    /* المفاتيح بتتنشر في التخزين الأول: الموقع بيدمجها وقت الطلب، والكوميت مرآة. */
    await writePublished(env, { featured: { keys: payload.featured.slice(), electric: payload.electric.slice(), title: { ar: payload.title.ar, en: payload.title.en || payload.title.ar } } },
      { featured: await baseHash({ keys: cat ? cat.featured : undefined, electric: cat && cat.electric ? cat.electric.models : undefined, title: cat ? cat.featuredTitle : undefined }) });
    let commit = null, commitError = null;
    try {
      const raw = await readRepoFile(env, 'assets/data/catalogue.json');
      if (!raw) throw new Error('الكتالوج مش موجود في الريبو');
      const repoCat = JSON.parse(raw);
      repoCat.featured = payload.featured.slice();
      repoCat.featuredTitle = { ar: payload.title.ar, en: payload.title.en || payload.title.ar };
      repoCat.electric = Object.assign({}, repoCat.electric || {}, { models: payload.electric.slice(), count: payload.electric.length });
      commit = await commitFiles(env, 'InShield admin: الأكثر مبيعاً وقسم الكهربا من اللوحة', [
        { path: 'assets/data/catalogue.json', content: JSON.stringify(repoCat, null, 1) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('featured:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, publishedAt: when, featured: payload.featured.length, electric: payload.electric.length });
  }

  /* ---- المستخدمين والصلاحيات ---- */
  if (path === 'users' && method === 'GET') {
    const users = await listUsers(env);
    return jsonResp({ ok: true, me: publicUser(session.user), perms: PERMS, users: users.map((u) => publicUser(u)) });
  }

  if (path === 'users/add' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const user = String(body.user || '').trim();
    const temp = normPass(body.temp);
    const perms = normPerms(body.perms);
    if (!/^[A-Za-z0-9._@-]{3,32}$/.test(user)) return jsonResp({ ok: false, error: 'اسم المستخدم ٣ حروف على الأقل، حروف إنجليزي وأرقام ونقطة أو شرطة بس' }, 400);
    for (const u of users) if (String(u.user).toLowerCase() === user.toLowerCase()) return jsonResp({ ok: false, error: 'الاسم ده مستخدم' }, 409);
    if (temp.length < 8) return jsonResp({ ok: false, error: 'كلمة المرور المؤقتة ٨ حروف على الأقل' }, 400);
    if (!perms.length) return jsonResp({ ok: false, error: 'اختار له قسم واحد على الأقل' }, 400);
    if (perms.indexOf(OWNER) !== -1) return jsonResp({ ok: false, error: 'مفيش حد بياخد كل الصلاحيات غير صاحب الحساب' }, 400);
    for (const p of perms) if (OWNER_ONLY.indexOf(p) !== -1) return jsonResp({ ok: false, error: 'النشر مش بيتوهب. الصلاحية دي لصاحب الحساب بس.' }, 400);
    const rec = {
      id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      user: user, hash: await hashPassword(temp), perms: perms,
      epoch: Date.now(), mustChange: true, owner: false, createdAt: new Date().toISOString()
    };
    users.push(rec);
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec) });
  }

  if (path === 'users/update' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    if (rec.owner) return jsonResp({ ok: false, error: 'صلاحيات صاحب الحساب ما بتتغيرش من هنا' }, 400);
    const perms = normPerms(body.perms);
    if (!perms.length) return jsonResp({ ok: false, error: 'سيب له قسم واحد على الأقل، أو اشيله' }, 400);
    if (perms.indexOf(OWNER) !== -1) return jsonResp({ ok: false, error: 'مفيش حد بياخد كل الصلاحيات غير صاحب الحساب' }, 400);
    for (const p of perms) if (OWNER_ONLY.indexOf(p) !== -1) return jsonResp({ ok: false, error: 'النشر مش بيتوهب. الصلاحية دي لصاحب الحساب بس.' }, 400);
    const changed = perms.length !== rec.perms.length || perms.some((p) => rec.perms.indexOf(p) === -1);
    rec.perms = perms;
    if (changed) rec.epoch = Date.now();
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec), changed: changed });
  }

  /* ترقية حساب لمستوى صاحب الحساب: نفس الصلاحيات وكل حاجة، بطلب من صاحب
     الحساب نفسه بس. التوهيب من شاشة الصلاحيات العادية لسه ممنوع — ده مسار
     منفصل ومقصود، ومحدش غير صاحب الحساب بيقدر ينفّذه. */
  if (path === 'users/owner' && method === 'POST') {
    if (!session.user || !session.user.owner) return jsonResp({ ok: false, error: 'الصلاحية دي لصاحب الحساب بس' }, 403);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    rec.owner = true;
    rec.perms = [OWNER];
    rec.epoch = Date.now();
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec) });
  }

  /* شيل علامة «الباسورد مؤقتة» من حساب، لصاحب الحساب بس. بتستخدم لما حد
     يغيّر باسورده والعلامة تفضل معلّقة عليه، أو لما صاحب الحساب يقرر يفتح
     حساب على طول. مابتلمسش الباسورد نفسه. */
  if (path === 'users/unlock' && method === 'POST') {
    if (!session.user || !session.user.owner) return jsonResp({ ok: false, error: 'الصلاحية دي لصاحب الحساب بس' }, 403);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    rec.mustChange = false;
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec) });
  }

  if (path === 'users/password' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    if (rec.owner) return jsonResp({ ok: false, error: 'كلمة مرور صاحب الحساب بتتغير من قسم بيانات الدخول' }, 400);
    const temp = normPass(body.temp);
    if (temp.length < 8) return jsonResp({ ok: false, error: 'كلمة المرور المؤقتة ٨ حروف على الأقل' }, 400);
    rec.hash = await hashPassword(temp);
    rec.mustChange = true;
    rec.epoch = Date.now();
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec) });
  }

  if (path === 'users/remove' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    if (rec.id === session.uid) return jsonResp({ ok: false, error: 'ما تقدرش تشيل نفسك' }, 400);
    /* صاحب الحساب بيتشال لو فيه صاحب حساب تاني بيفضل. آخر صاحب حساب في اللوحة
       ما بيتشالش أبداً: من غيره مفيش حد يقدر يدخل ولا يرجّع حد. */
    const kept = users.filter((u) => u.id !== rec.id);
    if (!kept.some((u) => u.owner)) {
      return jsonResp({ ok: false, error: 'ما ينفعش تشيل آخر صاحب حساب. لازم يفضل واحد على الأقل.' }, 400);
    }
    await writeUsersDoc(env, kept);
    return jsonResp({ ok: true, removed: rec.id });
  }

  return jsonResp({ ok: false, error: 'مسار غير معروف' }, 404);
}


/* الكاش: الملف اللي بيتنادى بـ?v= رقم ثابت مايتغيرش، فبيتخزن سنة immutable.
   الصور اللي من غير نسخة بتتخزن أسبوع، والـjs/css من غير نسخة يوم، والـHTML
   نفسه مايتخزنش عشان أي نشر يبان فوراً. */
/* الحدود المجانية اللي إحنا عايشين تحتها، من صفحات كلاودفلير نفسها،
   وكل صفحة عربية بتكلّفنا كام طلب — من القياس اللي اتعمل على الموقع. */
const LIMITS = {
  worker_requests: { day: 100000, label: 'طلبات الوركر' },
  kv_reads: { day: 100000, label: 'قرايات KV' },
  kv_writes: { day: 1000, label: 'كتابات KV' },
  do_requests: { day: 100000, label: 'طلبات الـDurable Object' }
};
const PER_VIEW = { worker: 11, kv_read: 4, do_request: 1 };

function cacheControlFor(pathname, search) {
  if (/[?&]v=\d+/.test(search || '')) return 'public, max-age=31536000, immutable';
  if (/\.(?:webp|jpe?g|png|avif|gif|svg|ico)$/i.test(pathname)) return 'public, max-age=604800';
  if (/\.(?:woff2?|ttf|otf)$/i.test(pathname)) return 'public, max-age=31536000, immutable';
  if (/\.(?:css|js|mjs)$/i.test(pathname)) return 'public, max-age=86400';
  /* صفحات HTML: كاش على الـedge (s-maxage) مع إعادة تحقق في الخلفية، عشان
     الطلبات ما توصلش الـWorker كل مرة وتقع تحت الضغط. */
  return 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400';
}

/* ترويسات أمان على كل رد: نفس الحاجة على الصفحات والأصول والأخطاء.
   سياسة المحتوى مفتوحة على اللي الموقع فعلاً بيستخدمه (سكربت فيسبوك للتعليقات،
   صور من نفس الموقع، خطوط محلية) وضيقة على أي حاجة تانية. */
const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'geolocation=(), microphone=(), camera=(), payment=()',
  'content-security-policy': [
    "default-src 'self'",
    /* بيكن Cloudflare Web Analytics: سكربت من نطاقهم وبيبعت ليهم. الحاجات
       دي بس اللي بتتفتح، والباقي زي ما هو. */
    "script-src 'self' https://connect.facebook.net https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://www.facebook.com https://connect.facebook.net",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'self' https://connect.facebook.net https://www.facebook.com https://cloudflareinsights.com",
    /* 'self' هنا مقصود: اللوحة بتفتح معاينة الموقع جوّه إطار على نفس النطاق.
       من غيرها المتصفح كان بيمنع المعاينة، والزرار كان بيبان وما بيعملش حاجة. */
    "frame-src 'self' https://www.facebook.com https://web.facebook.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join('; ')
};

function withSecurityHeaders(res) {
  const out = new Response(res.body, res);
  try { out.headers.set('x-content-rev', SITE_KVREV.v); } catch (e) {}
  for (const k in SECURITY_HEADERS) if (!out.headers.has(k)) out.headers.set(k, SECURITY_HEADERS[k]);
  /* لو فيه أكواد تتبع مسجّلة من اللوحة، بنفتح نطاقاتها هي بس. */
  if (TRACK_HOSTS && TRACK_HOSTS.length) {
    const csp = String(out.headers.get('content-security-policy') || '');
    if (csp) {
      const add = TRACK_HOSTS.join(' ');
      const next = csp
        .replace("script-src 'self'", "script-src 'self' " + add)
        .replace("connect-src 'self'", "connect-src 'self' " + add + " https://www.google-analytics.com")
        .replace("img-src 'self'", "img-src 'self' " + add);
      out.headers.set('content-security-policy', next);
    }
  }
  return out;
}

/* صفحة واحدة بشكل الموقع لل404 وللقفل المؤقت، من غير أي ملف خارجي. */
function plainPage(title, heading, line, extra) {
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex">' +
    '<title>' + title + ' | InShield</title><style>' +
    'html,body{margin:0;padding:0;background:#050f0a;color:#e9f3ec;' +
    'font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif}' +
    '.w{max-width:640px;margin:0 auto;padding:56px 20px;text-align:center}' +
    'img{width:190px;height:auto;margin-bottom:26px}' +
    'h1{font-size:24px;margin:0 0 12px}p{color:#93a89b;line-height:1.8;margin:0 0 26px;font-size:15px}' +
    'a.go{display:inline-block;background:#95CB73;color:#04120b;font-weight:700;text-decoration:none;' +
    'padding:12px 26px;border-radius:12px}' +
    '</style></head><body><div class="w">' +
    '<img src="/assets/img/logo.webp" alt="InShield" width="386" height="138">' +
    '<h1>' + heading + '</h1><p>' + line + '</p>' + (extra || '') +
    '<a class="go" href="/" data-i18n="work.crumbHome">الرئيسية</a></div></body></html>';
}

/* صفحة 404: صفحة كاملة مستقلة، مش قالب الموقع، عشان ما تتكسرش لو القالب اتغير.
   كل مسار مش معروف بيرجّعها بستاتس 404 بدل شاشة بيضا فاضية. */
function notFoundPage(suggest) {
  const sug = Array.isArray(suggest) ? suggest : [];
  const sugHTML = sug.length
    ? '<div style="margin:6px 0 18px"><div style="color:#93a89b;font-size:13px;margin-bottom:8px">يمكن تقصد واحدة من دول:</div>' +
      sug.map((x) => '<a class="btn" href="' + String(x.href).replace(/"/g, '&quot;') + '">' + String(x.label).replace(/[<>&]/g, '') + '</a>').join('') +
      '</div>'
    : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>الصفحة مش موجودة — إن شيلد InShield</title>
<meta name="robots" content="noindex,follow">
<meta name="theme-color" content="#050706">
<style>
:root{--ink:#050706;--green:#95CB73;--txt:#e9f3ec;--muted:#93a89b}
*{box-sizing:border-box}html,body{margin:0;padding:0}
body{background:radial-gradient(120% 90% at 50% -10%,#0d2417 0%,var(--ink) 60%);color:var(--txt);
font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;min-height:100vh;display:grid;place-items:center;padding:24px}
.card{max-width:520px;text-align:center}
.code{font:800 64px/1 "Segoe UI",Arial,sans-serif;color:var(--green);letter-spacing:2px}
h1{font-size:22px;margin:14px 0 8px}
p{color:var(--muted);font-size:15px;line-height:1.7;margin:0 0 20px}
a.btn{display:inline-block;margin:6px 4px;padding:12px 18px;border-radius:12px;text-decoration:none;
border:1px solid rgba(149,203,115,.34);color:var(--txt)}
a.primary{background:linear-gradient(160deg,var(--green),#2fb45a);color:#04120b;border:0;font-weight:700}
.en{direction:ltr;margin-top:26px;font-size:13px;color:var(--muted)}
</style></head><body>
<div class="card">
  <div class="code">404</div>
  <h1>الصفحة اللي بتدور عليها مش موجودة</h1>
  <p>يمكن اللينك اتغيّر أو فيه غلطة في الكتابة. اتفضل ارجع من هنا:</p>
  ${sugHTML}
  <a class="btn primary" href="/">الرئيسية</a>
  <a class="btn" href="/brands">الماركات</a>
  <a class="btn" href="/models">الموديلات</a>
  <a class="btn" href="/search">الكيتات</a>
  <a class="btn" href="https://wa.me/201147020100">واتساب</a>
  <a class="btn" href="tel:+201147020100">اتصال</a>
</div></body></html>`;
}

/* صفحة 404 بنفس قشرة الموقع: نفس الهيدر ونفس الشريط السفلي على الموبايل،
   والمحتوى هو كارت 404 بس. قبل كده كانت صفحة HTML مستقلة من غير هيدر ولا
   شريط، وكان فيها بلوك إنجليزي مكرر تحت العربي. */
const NOT_FOUND_BODY = '<div class="wrap page nf-page" style="padding:56px 0 72px;text-align:center">'
  + '<div style="font:800 64px/1 \'Segoe UI\',Arial,sans-serif;color:#95CB73;letter-spacing:2px">404</div>'
  + '<h1 style="font-size:24px;margin:14px 0 8px">الصفحة اللي بتدور عليها مش موجودة</h1>'
  + '<p class="muted" style="font-size:15px;line-height:1.8;margin:0 auto 22px;max-width:520px">يمكن اللينك اتغيّر أو فيه غلطة في الكتابة. اتفضل ارجع من هنا:</p>'
  + '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">'
  + '<a class="btn btn-primary" href="/">الرئيسية</a>'
  + '<a class="btn" href="/brands">الماركات</a>'
  + '<a class="btn" href="/models">الموديلات</a>'
  + '<a class="btn" href="/search">الكيتات</a>'
  + '<a class="btn" href="https://wa.me/201147020100">واتساب</a>'
  + '<a class="btn" href="tel:+201147020100">اتصال</a>'
  + '</div></div>';

/* صفحة فهرس الأدلة: /guides كانت بترجع 404 مع إن المقالات موجودة. */
const GUIDES_INDEX = [
  ['/guides/interior-protection', 'الكيت بيحمي إيه', 'الأجزاء اللي بيغطيها فيلم الحماية جوه العربية.'],
  ['/guides/screens', 'الشاشات والعدادات', 'حماية شاشة اللمس والعدادات الرقمية والبيانو بلاك.'],
  ['/guides/gauges-console', 'العدادات والكونسول', 'الكونسول الوسطى والعدادات: إيه اللي بيتغطى وإيه اللي لأ.'],
  ['/guides/tpu-film', 'فيلم TPU', 'الفيلم اللي بنشتغل بيه، وليه مش بيسيب أثر.'],
  ['/guides/which-kit-fits', 'كيت عربيتك', 'إزاي تعرف الكيت المناسب لعربيتك وسنتها.'],
  ['/guides/pre-cut-vs-hand-cut-ppf', 'مقصوص ولا مقصوص بالإيد', 'الفرق بين الكيت المقصوص مسبقًا والقص اليدوي.'],
  ['/guides/warranty-system', 'الضمان', 'إزاي تسجّل ضمانك وتتحقق منه.']
];

async function guidesIndexShell(env, request, url) {
  try {
    const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
    let html = await assetRes.text();
    const before = html;
    const body = '<div class="wrap page" style="padding:48px 0 72px">'
      + '<h1 style="font-size:26px;margin:0 0 8px">أدلة الحماية</h1>'
      + '<p class="muted" style="font-size:15px;line-height:1.8;margin:0 0 24px;max-width:640px">كل اللي بيتعلق بالكيت والفيلم والضمان، مشروح بالتفصيل.</p>'
      + '<div style="display:grid;gap:12px;max-width:760px">'
      + GUIDES_INDEX.map(function (g) {
          return '<a class="btn" style="display:block;text-align:right;padding:16px 18px" href="' + g[0] + '">'
            + '<strong style="display:block;margin-bottom:4px">' + g[1] + '</strong>'
            + '<span class="muted" style="font-size:13px">' + g[2] + '</span></a>';
        }).join('')
      + '</div></div>';
    html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
    html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
    html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + body + '</section>');
    if (html === before) return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'no-store' } });
    html = html.replace('<html', '<html data-static-page="1"');
    html = shellLang(html, wantsEn(request));
    const out = injectHead(html, {
      title: wantsEn(request) ? 'Protection guides - InShield' : 'أدلة الحماية — إن شيلد InShield',
      desc: wantsEn(request) ? 'Guides on interior protection kits, TPU film and warranty.' : 'أدلة عن كيتات الحماية الداخلية وفيلم TPU والضمان.',
      canonical: url.origin + '/guides'
    }, url.origin + '/guides', false);
    return new Response(out, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
  } catch (e) {
    return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'no-store' } });
  }
}

async function notFoundShell(env, request, url) {
  /* صفحة 404 ثابتة تمامًا: من غير أي قراءة من المخزن ومن غير بناء قشرة.
     البوتات بتضرب مسارات كتير، وكل 404 كان بيترندر بقشرة الموقع ويقرا نصوص
     وأقسام — ده اللي خلّى قراءات KV تخلص (٣ يناير). الكاش يوم كامل على
     الحافة، وصفحة واحدة صغيرة بتخدم كل المسارات الميتة. */
  return new Response(notFoundPage(), { status: 404, headers: STATIC_404_HEADERS });
}

async function notFoundShellOld(env, request, url) {
  try {
    const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
    let html = await assetRes.text();
    const before = html;
    html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
    html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
    html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + NOT_FOUND_BODY + '</section>');
    if (html === before) return new Response(notFoundPage(), { status: 404, headers: NOT_FOUND_HEADERS });
    html = html.replace('<html', '<html data-static-page="1"');
    html = shellLang(html, wantsEn(request));
    const out = injectHead(html, {
      title: wantsEn(request) ? 'Page not found - InShield' : 'الصفحة مش موجودة — إن شيلد InShield',
      desc: wantsEn(request) ? 'This page does not exist. Go back to the homepage.' : 'الصفحة اللي بتدور عليها مش موجودة. ارجع للرئيسية.',
      image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg'
    }, url.origin + '/404', true);
    return new Response(out, { status: 404, headers: NOT_FOUND_HEADERS });
  } catch (e) {
    return new Response(notFoundPage(), { status: 404, headers: NOT_FOUND_HEADERS });
  }
}

const STATIC_404_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=3600, s-maxage=86400',
  'x-robots-tag': 'noindex'
};
const NOT_FOUND_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  /* 404 كاش على الحافة ساعة: طلبات البوتات بترجع نفس المسار آلاف المرات،
     ومن غير كاش كل واحدة بتشغّل الوركر. ساعة كفاية، وأي صفحة جديدة بتظهر
     بعد كده عادي. */
  'cache-control': 'public, max-age=300, s-maxage=3600',
  'x-robots-tag': 'noindex'
};

/* ---------- robots.txt وsitemap.xml ----------
   الموقع كله على hash routes دلوقتي، وجوجل مش بيفهرس الجزء اللي بعد #،
   فالسايت ماب بيحط اللينك الأساسي لكل صفحة (اللي جوجل بيفهرسه فعلاً)
   وكمان الـhash route نفسه، عشان لما الرحلات تتحول لمسارات حقيقية
   تتغير دالة واحدة هنا وتفضل الخريطة صحيحة. */
/* أيقونة الموقع: /favicon.ico بيرجّع ملف ICO حقيقي من الأصول بدل 404.
   جوجل بياخد أيقونة الموقع من هنا، ولما بتغيب بيعرض كرة أرضية بدالها. */
async function faviconIco(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/assets/img/favicon.ico', request.url).toString(), { headers: { accept: 'image/*' } }));
    if (res && res.ok) {
      const buf = await res.arrayBuffer();
      return new Response(buf, {
        status: 200,
        headers: { 'content-type': 'image/x-icon', 'content-length': String(buf.byteLength), 'cache-control': 'public, max-age=604800' }
      });
    }
  } catch (e) {}
  return new Response('', { status: 404, headers: { 'cache-control': 'no-store' } });
}

function robotsTxt(url) {
  /* لو صاحب الموقع كتب robots من اللوحة، بنستخدمه زي ما هو. */
  if (SEO_DOC && SEO_DOC.robots) {
    return new Response(SEO_DOC.robots.replace(/\r\n/g, '\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=600' } });
  }
  /* العنوان الرسمي دايمًا، حتى لو الطلب جاي من دومين workers.dev — عشان
     مايطلعش في robots أو sitemap عنوان تاني للموقع. */
  const base = 'https://inshieldprotection.com';
  return new Response(
    'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ' + base + '/sitemap.xml\n',
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } }
  );
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/* كل صفحة في الموقع، من الكتالوج المدمج (الريبو + اللوحة). */
function sitemapRoutes(data, base, sections, guidePaths, screenCards) {
  const routes = ['/', '/brands', '/models', '/screens', '/electric', '/material', '/work', '/about', '/privacy', '/terms', '/credits', '/garage', '/warranty', '/book'];
  for (const gp of (Array.isArray(guidePaths) ? guidePaths : GUIDE_PATHS)) if (routes.indexOf(gp) < 0) routes.push(gp);
  const years = {};
  for (const b of (data.brands || [])) {
    if (!b || !b.id) continue;
    routes.push(brandPath(b.id));
    for (const m of (b.models || [])) {
      if (!m || !m.id) continue;
      routes.push(pathFor(b.id, m.id));
      for (const span of (m.years || [])) for (let y = span[0]; y <= span[1]; y++) years[y] = 1;
    }
  }
  Object.keys(years).map(Number).sort().forEach((y) => routes.push('/years/' + y));
  /* صفحات السيو الـ٢٢: من غيرهم جوجل مش هيعرف إنهم موجودين. */
  for (const sp of Object.keys(SEO_PATHS || {})) routes.push(sp);
  /* صفحة لكل نوع قطعة (طلب محمود، ٢ يناير): /parts/<slug> من الكتالوج نفسه. */
  const partSeen = {};
  for (const b of (data.brands || [])) {
    for (const m of (b.models || [])) {
      for (const pc of (m.pieces || [])) {
        const sl = partSlug(pc && (pc.en || pc.ar));
        if (sl && !partSeen[sl]) { partSeen[sl] = 1; routes.push('/parts/' + sl); }
      }
    }
  }
  /* الأقسام اللي بتتضاف من اللوحة وصفحات عناصرها: من غيرهم جوجل ما بيعرفش
     إنهم موجودين أصلًا، وكانوا بيفضلوا بره الخريطة للأبد. */
  for (const sec of (sections || [])) {
    if (!sec || !sec.slug || !sec.on) continue;
    routes.push('/' + sec.slug);
    for (const it of (sec.items || [])) { if (it && it.slug) routes.push('/' + sec.slug + '/' + it.slug); }
  }
  for (const c of screenCards) {
    if (c && c.brand && c.modelId) routes.push('/screens/' + c.brand + '/' + screenSlug(c.brand, c.modelId));
  }
  return routes.map((r) => base + r);
}

async function sitemapXml(env, request, url, memo) {
  const base = 'https://inshieldprotection.com';
  let data = {};
  try {
    const res = await mergedCatalogue(env, request, memo);
    data = await res.json();
  } catch (e) { data = {}; }
  /* صفحات قسم الشاشات: القسم نفسه + صفحة لكل موديل عنده كارت شاشة. */
  let screenCards = [];
  try {
    const sr = await env.ASSETS.fetch(new Request(new URL('/assets/data/screen-cards.json', request.url).toString()));
    if (sr.ok) { const sd = await sr.json(); screenCards = Array.isArray(sd.cards) ? sd.cards : []; }
  } catch (e) { screenCards = []; }
  /* الموديل المخفي من اللوحة مش بيتحط في الـsitemap: صفحته بترجع 404،
     وروابط 404 في الخريطة بتضر أكتر ما بتنفع. */
  try {
    const scrHide = await readScreensOver(env);
    if (scrHide && scrHide.hidden && scrHide.hidden.length) screenCards = screenCards.filter(function (c) { return scrHide.hidden.indexOf(c.modelId) < 0; });
  } catch (e) {}
  /* lastmod لكل صفحة على حدة، من ملف مولّد من تاريخ الـgit (tools/lastmod.mjs).
     تاريخ النهاردة لكل الصفحات كان بيخلّي جوجل يتجاهل الإشارة كلها، لأن
     lastmod اللي بيتغيّر كل يوم ما بيقولش إن الصفحة اتغيّرت. الفالباك تاريخ
     آخر نشر من اللوحة، وبعده تاريخ الكتالوج. */
  let routeMap = {};
  try {
    const map = await assetJson(env, request, '/assets/data/lastmod.json');
    if (map && map.routes && typeof map.routes === 'object') routeMap = map.routes;
  } catch (e) { /* من غير الخريطة: الفالباك */ }
  let published = '';
  try {
    const pub = await readPublished(env, memo);
    published = (pub && pub.updatedAt) ? String(pub.updatedAt).slice(0, 10) : '';
  } catch (e) { published = ''; }
  const fallback = published || ((data && data.updated) ? String(data.updated).slice(0, 10) : '2026-12-17');
  let secDoc = { items: [] };
  try { const sd = await env.CATALOGUE_KV.get('sections:v1', { type: 'json' }); if (sd && Array.isArray(sd.items)) secDoc = sd; } catch (e) { secDoc = { items: [] }; }
  let guidePaths = GUIDE_PATHS;
  try { guidePaths = (await guideMapFor(env)).paths; } catch (e) {}
  const urls = sitemapRoutes(data, base, secDoc.items || [], guidePaths, screenCards);
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => {
      const rel = u.slice(base.length) || '/';
      const lastmod = routeMap[rel] || fallback;
      return '  <url><loc>' + xmlEscape(u) + '</loc><lastmod>' + xmlEscape(lastmod) + '</lastmod></url>\n';
    }).join('') +
    '</urlset>\n';
  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
}

/* ---------- المسارات الحقيقية ----------
   الصفحة بتتخدم من نفس الـshell، والعنوان والوصف والcanonical بيتكتبوا في
   الHTML نفسه قبل ما يوصل للمتصفح. يعني crawler أو بوت واتساب بيقرا عنوان
   العربية من غير ما يشغّل جافاسكريبت. الجسم لسه بيترسم في المتصفح زي ما هو. */

let ROUTE_CACHE = { at: 0, cat: null };

/* الكتالوج المدمج، محفوظ في الisolate لمدة دقيقة: كل صفحات الموقع بتقرا
   نفس الملف، وقراءته لكل طلب كانت بتضاعف زمن أول بايت. */
async function routeCatalogue(env, request, memo) {
  const now = Date.now();
  /* الكاش بيتبع اللي اتنشر: لو حد نشر من اللوحة، الصفحات بتقرا الجديد فوراً
     بدل ما تستنى الدقيقة. قراءة المستند المنشور بتحصل أصلاً في كل طلب،
     فالبصمة دي مش بتكلّف قراية زيادة. */
  let version = 'none';
  try { const pubNow = await readPublished(env, memo); version = (pubNow && pubNow.updatedAt) || 'none'; } catch (e) {}
  /* المعاينة ممنوعة تشارك كاش الـisolate: الكتالوج اللي بيتحسب في طلب معاينة
     فيه المسودة، ولو اتحفظ هنا بيظهر للزوار في الطلبات اللي بعده. */
  const pv = !!(env && env.CATALOGUE_KV && env.CATALOGUE_KV.__pv);
  if (!pv && ROUTE_CACHE.cat && ROUTE_CACHE.version === version && now - ROUTE_CACHE.at < 5000) return ROUTE_CACHE.cat;
  let data = {};
  try {
    const res = await mergedCatalogue(env, request, memo);
    data = await res.json();
  } catch (e) { data = {}; }
  if (!pv) ROUTE_CACHE = { at: now, cat: data, version: version };
  return data;
}

/* صفحات الكيت اللي ليها كارت رسم حقيقي: نفس المانيفست اللي الموقع بيقراه،
   فالـ<img> في الـHTML ما بيشاورش على ملف مش موجود. */
let CARDS_CACHE = { at: 0, set: null };

async function cardSet(env, request, memo) {
  const now = Date.now();
  if (CARDS_CACHE.set && now - CARDS_CACHE.at < 60000) return CARDS_CACHE.set;
  const set = new Set();
  /* مصدر الكروت بقى ملف واحد صريح: assets/data/kit-cards.json. المانيفست
     القديم كان بيعدّ كل صفحة ليها كارت، والكروت القديمة اتشالت من الموقع
     (قرار محمود ٣٠ ديسمبر)، فكان هيرجّع رسومات مش موجودة. */
  try {
    const doc = await assetJson(env, request, '/assets/data/kit-cards.json');
    /* كروت رسمها مستطيل أخضر فاضي: مصدرها معاينة مبقتش رسمة، فبتتشال من
       العرض زي الموديل اللي مالوش كارت (صورة الصالون أو «اسألنا» بدلها). */
    const flat = new Set((doc && doc.flat) || []);
    for (const h of (doc && doc.handles) || []) if (h && !flat.has(h)) set.add(h);
  } catch (e) { /* من غير الملف: مفيش كروت، والباقي بيفضل صح */ }
  CARDS_CACHE = { at: now, set };
  return set;
}

/* رقم الواتساب من نفس ملف الإعداد اللي الموقع بيقراه، مش رقم مكتوب هنا. */
let WA_CACHE = { at: 0, n: '' };

async function waDigits(env, request) {
  const now = Date.now();
  if (WA_CACHE.n && now - WA_CACHE.at < 600000) return WA_CACHE.n;
  let n = '';
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/assets/js/config.js', request.url), { headers: request.headers }));
    const m = (await res.text()).match(/whatsapp\s*:\s*["']([0-9+]+)["']/);
    if (m) n = m[1].replace(/[^0-9]/g, '');
  } catch (e) { n = ''; }
  WA_CACHE = { at: now, n };
  return n;
}

function findRow(cat, brandId, modelId) {
  for (const b of (cat && cat.brands) || []) {
    if (b.id !== brandId) continue;
    for (const m of (b.models || [])) if (m.id === modelId) return { brand: b, model: m };
  }
  return null;
}

function yearsText(m) {
  const ys = (m && m.years) || [];
  const first = ys[0];
  if (!first) return '';
  return first[0] === first[1] ? String(first[0]) : first[0] + '-' + first[1];
}

/* نفس كلام العناوين اللي في app.js، مكتوب هنا كمان لأن ده اللي البوت بيقراه. */
/* عدد القطع = عدد الأرقام على الرسم، مش عدد صفوف القايمة: «6-9» أربع قطع. */
function pieceTotal(pieces) {
  const seen = new Set();
  for (const p of (pieces || [])) {
    const raw = String((p && p.n) || '').replace(/[\u2013\u2014]/g, '-');
    for (const part of raw.split(/[,\s]+/)) {
      const t = part.trim();
      if (!t) continue;
      const m = /^(\d+)-(\d+)$/.exec(t);
      if (m) { const a = +m[1], b = +m[2]; if (a > 0 && b >= a && b <= 99) for (let i = a; i <= b; i++) seen.add(i); }
      else if (/^\d+$/.test(t)) seen.add(+t);
    }
  }
  return seen.size;
}

/* لغة الصفحة من الكوكي: العنوان والوصف بيتكتبوا على السيرفر، فلو الزائر
   مختار الإنجليزي لازم العنوان يوصله إنجليزي من أول بايت مش بعد ما الجافاسكريبت
   يشتغل. الكوكي هي نفسها اللي app.js بيقراها (inshield_lang). */
function wantsEn(request) {
  const c = request.headers.get('cookie') || '';
  return /(?:^|;\s*)inshield_lang=en(?:;|$)/.test(c);
}

function headFor(kind, cat, hit, index, en) {
  const ORIGIN = 'https://inshieldprotection.com';
  if (kind.kind === 'model' && hit) {
    const b = hit.brand, m = hit.model;
    const nm = en
      ? ((b.name || b.ar) + ' ' + (m.name || m.nameAr || ''))
      : ((b.ar || b.name) + ' ' + (m.nameAr || m.name || ''));
    const yrs = yearsText(m);
    /* الزائر الإنجليزي بياخد عنوان ووصف إنجليزي في السيرفر: جوجل والتاب
       بيقروا اللي في الرد، مش اللي الجافاسكريبت بيحطه بعدين. */
    if (en) {
      const ORIGIN_EN = 'https://inshieldprotection.com';
      const imgEn = m.interior ? ('/' + String(m.interior).replace(/^\/+/, '')) : (m.exterior ? ('/' + String(m.exterior).replace(/^\/+/, '')) : '/assets/img/og/inshield-share-1200x630.jpg');
      return {
        title: 'Interior protection film ' + nm + (yrs ? ' ' + yrs : '') + ' | InShield',
        desc: 'Pre-cut TPU interior protection kit for ' + nm + (yrs ? ' ' + yrs : '') + ': screen, gauges and piano black. A clear film that guards the cabin against scratches.',
        image: ORIGIN_EN + imgEn,
        imageType: m.status === 'no_diagram' ? 'image/jpeg' : 'image/webp',
        imageWidth: m.status === 'no_diagram' ? 1200 : 558,
        imageHeight: m.status === 'no_diagram' ? 630 : 370,
        twitterImage: ORIGIN_EN + imgEn,
        noindex: false
      };
    }
    /* مفيش عدد قطع في أي عنوان أو وصف (قرار محمود، ٣٠ ديسمبر): العنوان ماركة
       وموديل وسنة وبس. */
    const some = 'الشاشة، العدادات، البيانو بلاك';
    return {
      title: 'فيلم حماية داخلي ' + nm + (yrs ? ' ' + yrs : '') + ' | إن شيلد',
      desc: 'كيت حماية داخلية (interior) لـ ' + nm + (yrs ? ' ' + yrs : '') + ': كيت مقصوص على المقاس زي ' + some + '. فيلم TPU شفاف بيحمي من الخدوش.',
      /* موديل من غير رسم صح: كارت الرسم بتاعه مش بتاعه، فبيتشارك بصورة
         الموقع العامة بدل صورة عربية تانية. */
      image: ORIGIN + (m.interior ? '/' + String(m.interior).replace(/^\/+/, '') : (m.exterior ? '/' + String(m.exterior).replace(/^\/+/, '') : '/assets/img/og/inshield-share-1200x630.jpg')),
      imageType: m.status === 'no_diagram' ? 'image/jpeg' : 'image/webp',
      /* مقاس الصورة الحقيقي: كارت الرسم 558x370، والصورة العامة 1200x630.
         كان مكتوب 1116x1116 على 648 صفحة، والكاش في واتساب بيعتمد عليه. */
      imageWidth: m.status === 'no_diagram' ? 1200 : 558,
      imageHeight: m.status === 'no_diagram' ? 630 : 370,
      twitterImage: ORIGIN + (m.interior ? '/' + String(m.interior).replace(/^\/+/, '') : (m.exterior ? '/' + String(m.exterior).replace(/^\/+/, '') : '/assets/img/og/inshield-share-1200x630.jpg')),
      noindex: false
    };
  }
  if (kind.kind === 'brand' && hit) {
    const b = hit.brand;
    const n = (b.models || []).length;
    const nm = b.ar || b.name;
    /* الزائر الإنجليزي: عنوان الصفحة والوصف إنجليزي (كانوا عربي في التاب). */
    if (en) {
      const nmEn = b.name || b.ar || '';
      return {
        title: 'Interior protection kits for ' + nmEn + ' — ' + n + ' models | InShield',
        desc: 'Every ' + nmEn + ' model we cut an interior protection kit for, ' + n + ' models. Pick your model and see the pieces.',
        image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
        noindex: false
      };
    }
    return {
      title: 'حماية سيارات ' + nm + ' — ' + n + ' موديل بكيتات مقصوصة | إن شيلد Protection',
      desc: 'كل موديلات ' + nm + ' اللي بنقصّ لها كيت حماية داخلي، ' + n + ' موديل. اختار موديلك وشوف القطع.',
      image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
      noindex: false
    };
  }
  if (kind.kind === 'year') {
    if (en) return {
      title: kind.year + ' car models — interior protection kits | InShield',
      desc: 'Every ' + kind.year + ' car we have a pre-cut interior protection kit for.',
      image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
      noindex: false
    };
    return {
      title: 'موديلات ' + kind.year + ' — كيتات حماية داخلية | إن شيلد',
      desc: 'كل العربيات موديل ' + kind.year + ' اللي عندنا لها كيت حماية داخلي مقصوص على المقاس.',
      image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
      noindex: false
    };
  }
  const names = {
    brands: ['ماركات العربيات — كيتات حماية مقصوصة | إن شيلد Protection', 'كل ماركة بنقصّ لها كيت انتريور (interior) على المقاس، وحماية داخلية للمقصورة الداخلية. اختار ماركتك ووصل لموديل عربيتك.'],
    models: ['كل موديلات العربيات — كيتات انتريور وحماية داخلية | إن شيلد', 'كل موديلات العربيات: كيت انتريور (interior) بفيلم TPU مقصوص على المقاس. دوّر بالعربية أو بالقطعة.'],
    electric: ['العربيات الكهربائية — حماية انتريور مقصوصة | إن شيلد', 'حماية داخلية للعربيات الكهربائية: كيت انتريور (interior) مقصوص على المقاس بيحمي المقصورة الداخلية.'],
    material: ['الفيلم — فيلم حماية TPU | إن شيلد', 'TPU شفاف من InShield Protection بيحمي المقصورة الداخلية من الخدوش، ومقصوص على مقاس عربيتك.'],
    work: ['شغلنا — كيتات حماية انتريور | إن شيلد', 'صور من شغل إن شيلد بروتيكشن: كيتات حماية داخلية مركّبة على عربيات حقيقية.'],
    search: ['بحث قطع الحماية — إن شيلد Protection', 'دوّر على عربيتك أو على قطعة حماية معينة.'],
    credits: ['حقوق الصور — إن شيلد', 'مصادر صور الكابينة، ورسمات الكيت، وتقييمات العملاء، وأسماء الماركات وشعاراتها.']
  };
  const namesEn = {
    brands: ['Car makes - pre-cut protection kits | InShield', 'Browse every make we cut an interior protection kit for, and get to your model.'],
    models: ['All car models - interior protection kits | InShield', 'Every car model: TPU interior protection cut to fit. Search by car or by piece.'],
    electric: ['Electric cars - interior protection kits | InShield', 'TPU interior protection cut to fit for the electric cars we cover.'],
    material: ['The film - InShield protection', 'The film we cut to your car: clear TPU that guards against scratches.'],
    work: ['Our work | InShield', "Photos of InShield's work: interior protection kits on real cars."],
    search: ['Search protection pieces | InShield', 'Find your car, or a specific protection piece.'],
    credits: ['Image credits | InShield', 'Where the cabin photos, kit drawings, customer reviews and brand names and logos come from.']
  };
  const table = en ? namesEn : names;
  const pair = table[kind.kind === 'section' ? kind.name : 'models'] || table.models;
  return { title: pair[0], desc: pair[1], image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg', noindex: kind.kind === 'section' && kind.name === 'search' };
}

/* ---------- structured data للصفحات اللي السيرفر بيبنيها ----------
   صفحات الموديلات عندها BreadcrumbList + WebPage من زمان. الباقي (الماركات،
   السنين، صفحات الأقسام، الدلائل) كان من غير أي schema، فجوجل مش فاهم إنها
   صفحات قوايم. كل بلوك هنا مبني من نفس البيانات اللي الصفحة بتعرضها. */
function ldScript(obj) {
  return '<script type="application/ld+json">' + JSON.stringify(obj).replace(/</g, '\\u003c') + '</script>';
}

function yearModelRows(cat, year) {
  const rows = [];
  for (const b of (cat && cat.brands) || []) {
    for (const m of (b.models || [])) {
      if (!m || !m.id) continue;
      const inYear = (m.years || []).some((r) => year >= r[0] && year <= (r[1] == null ? r[0] : r[1]));
      if (inYear) rows.push({ b: b, m: m });
    }
  }
  return rows;
}

function jsonLdFor(kind, cat, hit, url) {
  const ORIGIN = 'https://inshieldprotection.com';
  try {
    if (!kind) return '';
    if (kind.kind === 'brand' && hit && hit.brand) {
      const b = hit.brand;
      const ar = b.ar || b.name || '';
      /* الكهربا مش بتتعدّد في بيانات الماركة (طلب محمود، ٢ يناير): مكانها /electric. */
      const models = (b.models || []).filter((m) => m && m.id && !m.electric);
      return ldScript({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'كيتات حماية إن شيلد — ' + ar,
        inLanguage: 'ar',
        url: ORIGIN + brandPath(b.id),
        isPartOf: { '@type': 'WebSite', name: 'InShield', url: ORIGIN + '/' },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: models.length,
          itemListElement: models.map((m, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: (ar + ' ' + (m.nameAr || m.name || '')).trim(),
            url: ORIGIN + pathFor(b.id, m.id)
          }))
        }
      });
    }
    if (kind.kind === 'year') {
      const rows = yearModelRows(cat, kind.year);
      return ldScript({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'موديلات ' + kind.year + ' — كيتات حماية إن شيلد',
        inLanguage: 'ar',
        url: ORIGIN + '/years/' + kind.year,
        isPartOf: { '@type': 'WebSite', name: 'InShield', url: ORIGIN + '/' },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: rows.length,
          itemListElement: rows.map((r, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: ((r.b.ar || r.b.name || '') + ' ' + (r.m.nameAr || r.m.name || '')).trim(),
            url: ORIGIN + pathFor(r.b.id, r.m.id)
          }))
        }
      });
    }
    if (kind.kind === 'section') {
      const head = headFor(kind, cat, hit, null, false);
      return ldScript({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: head.title,
        description: head.desc,
        inLanguage: 'ar',
        url: ORIGIN + (url ? new URL(url).pathname : '/'),
        isPartOf: { '@type': 'WebSite', name: 'InShield', url: ORIGIN + '/' }
      });
    }
  } catch (e) { /* الschema ما يصحش يوقف الصفحة */ }
  return '';
}

function injectHead(html, head, canonical, noindex) {
  /* البانرات بتتحقن هنا، في نقطة واحدة، عشان كل صفحة بيبنيها السيرفر تعدي عليها. */
  let headPath = '/';
  try { headPath = new URL(canonical).pathname; } catch (e) {}
  try { html = injectBanners(html, headPath); } catch (e) {}
  /* قبل/بعد: سكشن مستقل بيظهر على صفحة العربية وصفحة الفيلم بس، ومش بيطلع خالص لو مفيش صور منشورة. */
  try { html = injectBeforeAfter(html, headPath, BA_DOC, false); } catch (e) {}
  /* القائمة وروابط الفوتر من اللوحة (لو اتنشرت). */
  try { html = withChrome(html, CHROME_DOC); } catch (e) {}
  /* تعديلات السيو اللي من اللوحة بتغلب اللي الكود بيحسبه. */
  try { head = seoHead(head, headPath, SEO_DOC); } catch (e) {}
  try { html = injectSectionNav(html, SECTION_DOC, false); } catch (e) {}
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(head.title) + '</title>');
  out = out.replace(/<meta name="description" content="[\s\S]*?">/, '<meta name="description" content="' + esc(head.desc) + '">');
  out = out.replace(/<meta property="og:title" content="[\s\S]*?">/, '<meta property="og:title" content="' + esc(head.title) + '">');
  out = out.replace(/<meta property="og:description" content="[\s\S]*?">/, '<meta property="og:description" content="' + esc(head.desc) + '">');
  out = out.replace(/<meta property="og:image" content="[\s\S]*?">/, '<meta property="og:image" content="' + esc(head.image) + '">');
  out = out.replace(/<meta name="twitter:title" content="[\s\S]*?">/, '<meta name="twitter:title" content="' + esc(head.title) + '">');
  out = out.replace(/<meta name="twitter:description" content="[\s\S]*?">/, '<meta name="twitter:description" content="' + esc(head.desc) + '">');
  /* صورة المشاركة: النوع والأبعاد ونسخة تويتر لازم يتبعوا نفس الصورة.
     صفحات الموديلات صورتها كارت webp مربّع، وكانت بتتقدّم كـjpeg 1200×630. */
  out = out.replace(/<meta property="og:image:type" content="[\s\S]*?">/, '<meta property="og:image:type" content="' + esc(head.imageType || 'image/jpeg') + '">');
  out = out.replace(/<meta property="og:image:width" content="[\s\S]*?">/, '<meta property="og:image:width" content="' + esc(String(head.imageWidth || 1200)) + '">');
  out = out.replace(/<meta property="og:image:height" content="[\s\S]*?">/, '<meta property="og:image:height" content="' + esc(String(head.imageHeight || 630)) + '">');
  out = out.replace(/<meta name="twitter:image" content="[\s\S]*?">/, '<meta name="twitter:image" content="' + esc(head.twitterImage || head.image) + '">');
  /* canonical واحد بس في الصفحة: لو الـshell جابه، بنستبدله، مش بنضيف
     واحد تاني - اتنين canonical معناهم إن جوجل يختار واحد منهم بنفسه. */
  const canonicalTag = '<link rel="canonical" href="' + esc(canonical) + '">';
  if (/<link rel="canonical"[^>]*>/.test(out)) out = out.replace(/<link rel="canonical"[^>]*>/, canonicalTag);
  const extra = '<meta property="og:url" content="' + esc(canonical) + '">' +
    (noindex ? '<meta name="robots" content="noindex,follow">' : '');
  out = out.replace('</head>', (out.indexOf('rel="canonical"') > -1 ? '' : canonicalTag) + extra + '\n</head>');
  /* الكلمات المفتاحية (لو محددة من اللوحة) وأكواد التتبع كملف، لأن سياسة
     المحتوى بتمنع أي سكربت جوّه الصفحة. */
  try {
    if (head.keywords) out = out.replace('</head>', '<meta name="keywords" content="' + esc(head.keywords) + '">\n</head>');
    if (SEO_DOC.track && (SEO_DOC.track.ga || SEO_DOC.track.gtm || SEO_DOC.track.pixel || SEO_DOC.track.head || SEO_DOC.track.body)) {
      if (out.indexOf('/track.js') < 0) out = out.replace('</body>', '<script src="/track.js" defer></script>\n</body>');
    }
  } catch (e) {}
  /* structured data للصفحة اللي بيبنيها السيرفر: بلوك واحد قبل </head>. */
  if (head.jsonld) out = out.replace('</head>', () => head.jsonld + '\n</head>');
  /* بيانات المحل على كل صفحة بيبنيها السيرفر، مش على الرئيسية بس */
  out = withLocalBusiness(out);
  return out;
}

/* id الموديل -> مساره. دي الحقيقة اللي المتصفح بيقراها عشان يبني اللينكات. */
/* خريطة المسارات للصفحات اللي مش بتعدي على serveRoute: الرئيسية والأدلة
   والصفحات التعريفية. من غيرها الأبلكيشن مالوش id لكل slug، فـ#/kit/<brand>/<slug>
   كان بيروح /models بدل صفحة الكيت. */
async function routeMapTagFor(env, request, memo) {
  try {
    const cat = await routeCatalogue(env, request, memo || {});
    if (!cat || !cat.brands) return '';
    return routeMapTag(cat);
  } catch (e) { return ''; }
}

function routeMapTag(cat) {
  const map = {};
  for (const b of (cat && cat.brands) || []) {
    for (const m of (b.models || [])) {
      if (m && m.id) map[m.id] = pathFor(b.id, m.id);
    }
  }
  const brands = {};
  for (const b of (cat && cat.brands) || []) if (b && b.id) brands[b.id] = brandPath(b.id);
  return '<script type="application/json" id="route-map">' +
    JSON.stringify({ models: map, brands: brands }).replace(/</g, '\\u003c') + '</script>';
}

async function serveRoute(env, request, url, memo) {
  const path = url.pathname;
  /* مسار واحد لكل صفحة: شرطة زيادة أو حروف كبيرة بيتحوّلوا بـ301. */
  /* خطوة واحدة لكل تعديل: مسار واحد لكل صفحة، مش سلسلة تحويلات. */
  /* الشكل الواحد: شرطة زيادة، حروف كبيرة، وشرطة سفلية بتبقى شرطة عادية. */
  const cleanPath = (path.length > 1 ? path.replace(/\/+$/, '') : path).replace(/_/g, '-');
  const canonPath = cleanPath.toLowerCase();
  if (canonPath !== path) {
    return new Response(null, { status: 301, headers: { location: canonPath + url.search, 'cache-control': 'public, max-age=3600' } });
  }
  /* اسم ماركة مكتوب غلط في لينك قديم: /brands/<الغلط>/<أي حاجة> بيتحوّل 301
     على نفس المسار بالاسم الصح، من غير ما نقرا الكتالوج أصلًا. */
  const aliasSegs = path.split('/').filter(Boolean);
  if (aliasSegs.length >= 2 && aliasSegs[0] === 'brands') {
    const badBrand = decodeURIComponent(aliasSegs[1]).toLowerCase();
    const goodBrand = BRAND_ALIASES[badBrand];
    if (goodBrand) {
      const fixed = '/brands/' + goodBrand + (aliasSegs.length > 2 ? '/' + aliasSegs.slice(2).join('/') : '');
      return new Response(null, { status: 301, headers: { location: fixed + url.search, 'cache-control': 'public, max-age=3600' } });
    }
  }
  /* الكتالوج بيتقرا مرة واحدة للصفحة: الفهرس والعنوان من نفس القراءة،
     بدل تلات قراءات ودمج في كل طلب. */
  const cat = await routeCatalogue(env, request, memo);
  const index = buildIndex(cat);
  /* شكل واحد لكل لينك: /brands/<brand>/<slug>. أي شكل قريب بيتحوّل بـ301
     خطوة واحدة، مش سلسلة. الأشكال: بالـid بدل الـslug، من غير /brands،
     حروف كبيرة (اتعمل فوق)، شرطة في الآخر (اتعمل فوق). */
  const segs = path.split('/').filter(Boolean);
  if (segs.length === 2) {
    const bId = decodeURIComponent(segs[0]).toLowerCase();
    const map = index.brands[bId];
    if (map) {
      const token = decodeURIComponent(segs[1]).toLowerCase();
      const mId = map[token] || map[token.replace(/-+$/, '')];
      if (mId) {
        return new Response(null, {
          status: 301,
          headers: { location: pathFor(bId, mId) + url.search, 'cache-control': 'public, max-age=3600' }
        });
      }
    }
  }
  let kind = resolvePath(index, path);
  /* /brands/<brand>/<بدون سنين>: موديل واحد بس بيطابق → 301 ليه، أكتر من
     واحد → صفحة الماركة. قبل كده كان 404. */
  if (!kind && segs.length === 3 && segs[0] === 'brands') {
    const bId = decodeURIComponent(segs[1]).toLowerCase();
    const map = index.brands[bId];
    if (map) {
      const token = decodeURIComponent(segs[2]).toLowerCase();
      const ids = {};
      Object.keys(map).forEach((k) => { if (k === token || k.indexOf(token + '-') === 0) ids[map[k]] = 1; });
      const list = Object.keys(ids);
      if (list.length === 1) {
        return new Response(null, { status: 301, headers: { location: pathFor(bId, list[0]) + url.search, 'cache-control': 'public, max-age=3600' } });
      }
      if (list.length > 1) {
        return new Response(null, { status: 301, headers: { location: brandPath(bId) + url.search, 'cache-control': 'public, max-age=3600' } });
      }
    }
  }
  /* الموديل اللي اتحلّ: لو المسار مش هو الصيغة الصح (مكتوب بالإيد مثلاً)
     بنحوّله على الصيغة الصح بـ301 بدل ما نخدمه على عنوانين. */
  if (kind && kind.kind === 'model') {
    const canon = pathFor(kind.brandId, kind.modelId);
    if (canon !== path) {
      return new Response(null, {
        status: 301,
        headers: { location: canon + url.search, 'cache-control': 'public, max-age=3600' }
      });
    }
  }
  let hit = null;
  if (kind && (kind.kind === 'model' || kind.kind === 'brand')) {
    for (const b of cat.brands || []) {
      if (b.id !== kind.brandId) continue;
      if (kind.kind === 'brand') { hit = { brand: b }; break; }
      const m = (b.models || []).filter((x) => x.id === kind.modelId)[0];
      if (m) { hit = { brand: b, model: m }; break; }
    }
  }
  BANNER_DOC = await readBanners(env);
  try { BA_DOC = await readBeforeAfter(env); } catch (e) { BA_DOC = null; }
  SECTION_DOC = await readSections(env);
  try { CHROME_DOC = await readChromeLive(env); } catch (e) { CHROME_DOC = null; }
  try { SEO_DOC = await seoRead(env); TRACK_HOSTS = trackHosts(SEO_DOC.track); } catch (e) { SEO_DOC = emptySeo(); TRACK_HOSTS = []; }
  /* تحويل 301 من اللوحة: رابط قديم بيروح للجديد قبل أي حاجة تانية. */
  try { const to = seoRedirect(url.pathname, SEO_DOC); if (to) return Response.redirect(url.origin + to, 301); } catch (e) {}
  const shell = await env.ASSETS.fetch(new Request(new URL('/index.html', url), { headers: request.headers }));
  let html = await shell.text();
  /* خريطة المسارات: المتصفح بيبني بيها لينكات الكروت والكروت من غير ما يبقى
     عنده نسخة تانية من قاعدة الslug. بتتكتب كـJSON مش كسكربت، فسياسة
     المحتوى (script-src 'self') ما بتوقفش حاجة. */
  html = html.replace('</body>', routeMapTag(cat) + '\n</body>');
  const notFound = !kind || (kind.kind !== 'section' && kind.kind !== 'year' && !hit) || (kind.kind === 'brand' && !hit);
  const head = headFor(kind || { kind: 'models' }, cat, hit, index, wantsEn(request));
  head.jsonld = jsonLdFor(kind, cat, hit, url);
  if (notFound) {
    /* مسار قريب من موديل: بنقترح أقرب الموديلات بدل صفحة 404 جافة. */
    let suggest = [];
    try {
      const bId = segs.length >= 2 && segs[0] === 'brands' ? decodeURIComponent(segs[1]).toLowerCase() : (segs.length ? decodeURIComponent(segs[0]).toLowerCase() : '');
      const token = (segs.length >= 3 && segs[0] === 'brands') ? decodeURIComponent(segs.slice(2).join('-')).toLowerCase() : (segs.length >= 2 ? decodeURIComponent(segs[1]).toLowerCase() : '');
      const b = (cat.brands || []).filter((x) => x.id === bId)[0];
      if (b && token) {
        const words = token.split('-').filter((w) => w && !/^\d{4}$/.test(w));
        const scored = (b.models || []).map((m) => {
          const sl = slug(b.id, m.id);
          let sc = 0;
          words.forEach((w) => { if (sl.indexOf(w) > -1) sc += 1; });
          return { m, sl, sc };
        }).filter((x) => x.sc > 0).sort((a, c) => c.sc - a.sc).slice(0, 6);
        suggest = scored.map((x) => ({ href: pathFor(b.id, x.m.id), label: x.m.nameAr || x.m.name || x.sl }));
      } else if (b) {
        suggest = (b.models || []).slice(0, 6).map((m) => ({ href: pathFor(b.id, m.id), label: m.nameAr || m.name || slug(b.id, m.id) }));
      }
    } catch (e) { suggest = []; }
    return new Response(notFoundPage(suggest), { status: 404, headers: NOT_FOUND_HEADERS });
  }
  /* الجسم: نفس الكلام اللي في العنوان، مكتوب في الـHTML. #view-home بيتخفي
     و#view-app بياخد المحتوى، وأبلكيشن المتصفح بيستبدله بالعرض التفاعلي. */
  const _pd = await readPrices(env);
  const _pk = hit && hit.model ? (hit.model.handle || hit.model.id) : '';
  const _p = _pk ? (_pd.handles || {})[_pk] : null;
  const _price = (!pricesHidden(_pd) && _p && _p.show !== false && String(_p.v || '').trim()) ? ('السعر: ' + String(_p.v).trim()) : '';
  const _draws = await assetJson(env, request, '/assets/data/screens-drawings.json').catch(function () { return null; });
  const block = buildSsr({ kind, cat, hit, cards: await cardSet(env, request, memo), wa: await waDigits(env, request), price: _price, trim: (url.searchParams.get('t') || '').trim(),
    draws: _draws });
  if (block) {
    /* صفحة العربية بتفضل نسخة السيرفر: بلوك الطلب بأسماء القطع، والرسمة،
       والشريط اللاصق (kit-order.js) كلهم في الـHTML. قبل كده أبلكيشن
       المتصفح كان بيمسح الصفحة ويبني نسخته، فالكارت كان بيطلع أبيض بتشيك
       بوكس من غير أسماء والشريط مكنش بيظهر (طلب ٢ يناير). */
    if (kind.kind === 'model') html = html.replace('<html', '<html data-static-page="1"');
    html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
    /* عنوان h1 واحد في الصفحة: عنوان العربية. عنوان الرئيسية في الهوم شل
       بيتحول لـdiv على مسارات المحتوى، عشان أول h1 اللي جوجل بيقراه في
       صفحة عربية يبقى اسم العربية مش شعار الموقع. */
    html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
    html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app">' + block + '</section>');
  }
  const canonical = url.origin + path;
  /* صفحة /models بتتبني من الكتالوج: أي نشر لازم يبان فورًا، فمافيش كاش
     على الحافة ولا في المتصفح. (٢ يناير) */
  const pageCache = path === '/models'
    ? 'no-store'
    : 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400';
  return new Response(injectHead(html, head, canonical, !!head.noindex), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': pageCache }
  });
}

/* صفحة دليل أو صفحة تعريفية: نفس الـshell بتاع الموقع، بس الهوم بيتخفي
   والبودي الثابت بيتحط في #view-app، والعنوان والوصف بيتكتبوا في الهيد.
   لو أي واحد من الاتنين string match فشل، الصفحة بتطلع هوم بعنوان دليل —
   عشان كده الفحص بعد النشر بيبص على التلاتة: الهوم مش موجود، البودي موجود،
   والعنوان صح. */
/* صفحة قسم: نفس الـshell بتاع الموقع (هيدر وفوتر وخطوط)، والبودي بيتحط في
   #view-app زي صفحات الأدلة. مفيش قالب جديد ومفيش تنسيق جديد. */
/* الهيدر والفوتر وزرار اللغة بلغة العميل على السيرفر.
   الصفحات اللي السيرفر بيبنيها (الضمان، الجراج، الأقسام) الأبلكيشن ما بيدخلهاش،
   فكانت القوايم والاتجاه وزرار اللغة بيفضلوا عربي والبودي إنجليزي: صفحة نص نص. */
const SHELL_EN = [
  ['الرئيسية', 'Home'], ['الماركات', 'Brands'], ['الموديلات', 'Models'],
  ['سابقة الأعمال', 'Our work'], ['الكيتات', 'Kits'], ['القطع', 'Kits'],
  ['الماتريال', 'Material'], ['الشاشات والعدادات', 'Screens & gauges'], ['الضمان', 'Warranty'], ['الجراج', 'Garage'],
  ['ليه إن شيلد', 'Why InShield'], ['تواصل', 'Contact'], ['واتساب', 'WhatsApp'],
  ['اللغة', 'Language'], ['تسوّق', 'Shop'], ['الكتالوج', 'Catalogue'],
  ['ابحث عن عربيتك', 'Find your car'], ['الأسئلة الشائعة', 'FAQ'],
  ['إيه اللي الكيت بيحميه', 'What the kit protects'],
  ['إزاي تعرف كيت عربيتك', 'How to know your kit'],
  ['من نحن', 'About us'], ['سياسة الخصوصية', 'Privacy policy'],
  ['الشروط والأحكام', 'Terms'], ['اتصال وواتساب', 'Call and WhatsApp'],
  ['فيسبوك', 'Facebook'], ['افتح صفحتنا', 'Open our page'],
  ['دليل الحماية', 'Protection guide'],
  ['حماية الشاشة', 'Screen protection'],
  ['العدادات والكونسول', 'Cluster and console'],
  ['فيلم TPU', 'TPU film'],
  ['القص بالماكينة مقابل القص بالقطر', 'Machine cutting vs hand cutting'],
  ['الضمان الإلكتروني', 'Electronic warranty'],
  ['اللوكيشن', 'Location'], ['افتح اللوكيشن على الخريطة', 'Open the location on the map'],
  ['مصادر الصور', 'Image credits'], ['دخول الإدارة', 'Admin login']
];

function shellLang(html, en) {
  if (!en) return html;
  /* علامة data-static-page بتتحط قبل الدالة دي، فالاستبدال على السمتين نفسهم */
  let out = html.replace(/<html([^>]*)\blang="ar"([^>]*)dir="rtl"/, '<html$1lang="en"$2dir="ltr"');
  out = out.replace('placeholder="دور على ماركة أو موديل…"', 'placeholder="Search a make or model…"');
  out = out.replace(/(<button class="lang-btn" id="langToggle"[^>]*>)EN(<\/button>)/, '$1ع$2');
  out = out.replace(/(<button class="lang-btn" id="langToggle2"[^>]*>)EN(<\/button>)/, '$1ع$2');
  for (const pair of SHELL_EN) out = out.split('>' + pair[0] + '<').join('>' + pair[1] + '<');
  return out;
}

async function sectionPage(env, request, url, path, sec) {
  SECTION_DOC = await readSections(env);
  const en = wantsEn(request);
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
  let html = await assetRes.text();
  const before = html;
  html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
  /* الأقسام الفرعية: كارت لكل قسم ابن + لينك رجوع للأب. */
  let body = wrapSectionBody(sectionBodyHtml(sec, en, await waDigits(env, request).catch(function () { return ''; })), SECTION_DOC, sec, en);
  /* صفحة الفيلم فيها زرار واتساب للطلب، فبيتقف جنبه «احجز معاد» (طلب محمود،
     ١ يناير). الصفحة نصّها من اللوحة، فالزرار بيتحط هنا مش في النص. */
  if (path === '/material' && body.indexOf('</article>') > 0) {
    body = body.replace('</article>', '<p class="scr-book-row"><a class="scr-book" href="/book">' + (en ? 'Book an appointment' : 'احجز معاد') + '</a></p></article>');
  }
  html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + body + '</section>');
  html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
  if (html === before) return new Response('section shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
  /* علامة للعميل: الصفحة دي بيبنيها السيرفر كاملة، فالأبلكيشن ما ياخدهاش ويحط
     مكانها «مش موجود» ولا الرئيسية. */
  html = html.replace('<html', '<html data-static-page="1"');
  html = injectSectionNav(html, SECTION_DOC, en);
  const title = en ? (sec.titleEn || sec.titleAr) : (sec.titleAr || sec.titleEn);
  const raw = en ? (sec.body && (sec.body.textEn || sec.body.textAr)) : (sec.body && (sec.body.textAr || sec.body.textEn));
  const desc = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 155);
  return new Response(injectHead(html, {
    title: title + ' | InShield',
    desc: desc,
    image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg',
    jsonld: ldScript({
      '@context': 'https://schema.org',
      '@type': /^\/(about|credits)/.test(path) ? 'AboutPage' : 'WebPage',
      name: title,
      description: desc,
      inLanguage: en ? 'en' : 'ar',
      url: url.origin + path,
      isPartOf: { '@type': 'WebSite', name: 'InShield', url: url.origin + '/' }
    })
  }, url.origin + path, false), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' }
  });
}


/* ---------- صفحات القطع: /parts/<slug> ----------
   كل قطعة في الكتالوج ليها صفحة (طلب محمود، ٢ يناير: «كل قطعة لها صفحة»).
   الصفحة بتتبني من بيانات الكتالوج نفسها: الاسم، عدد الموديلات اللي فيها
   القطعة، وبتقول بتتحمي من إيه وفين بتتركب. النص الجاهز للقطع الأساسية،
   والباقي بياخد سطر عام من نفس النبرة. */
const PART_COPY = {
  'screen': ['الشاشة', 'أكتر جزء بيتلمس في العربية وأول جزء بيبان فيه الخدش. الفيلم بيغطيها بشفاف من غير ما يغيّر شكلها.'],
  'gauges': ['العدادات', 'العدادات ورا الطارة بتاخد الشمس والتراب طول النهار، وأول مسحة بتحرّك التراب على السطح.'],
  'center-console': ['الكونسول الوسطى', 'المفتاح والفنجان والموبايل بيتحطوا ويشالوا من هنا كل يوم، والبيانو بلاك بيورّي كل علامة.'],
  'door-trim': ['البيانو بلاك في الأبواب', 'كل مرة تفتح الباب إيدك بتروح على نفس البقعة الصغيرة، والخدش بيتراكم فيها.'],
  'steering-wheel-button': ['أزرار التحكم في الطارة', 'الإبهام على الأزرار طول السواقة، والظفر والخاتم بيسيبوا علامات على السطح اللامع.'],
  'dashboard-trim': ['التابلوه', 'التابلوه بيتعرض للشمس والتراب أكتر من أي جزء، والخدوش بتتراكم من غير ما تاخد بالك.'],
  'rear-ac': ['فتحة التكييف الخلفية', 'الفتحة في نص الكابينة، وبيتحدف عليها حاجات وبتتلمس بإيد وأحذية وأكياس.'],
  'cabin-light': ['إضاءة الكابينة', 'الأسطح اللامعة حوالين الإضاءة بتورّي أي علامة من أول لمسة.'],
  'ac-control': ['مفاتيح التكييف', 'مفاتيح التكييف بتتلمس كل مرة تظبط الهوا، والسطح اللامع بيبان فيه الخدش.'],
  'console': ['الكونسول', 'منطقة الكونسول هي اللي بتستقبل كل حاجة بتتحط وتتشال في العربية.']
};
function partSlug(s) {
  return String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}
async function partsGuide(env, request, path) {
  const slug = String(path).replace(/^\/parts\//, '').replace(/\/+$/, '');
  if (!slug) return null;
  let cat = null;
  try { cat = await assetJson(env, request, '/assets/data/catalogue.json'); } catch (e) { cat = null; }
  /* الموديلات اللي اللوحة ضافتها بتبقى في الكتالوج المدمج مش في ملف الريبو،
     وصفحة قطعها كانت بترجع ٤٠٤ وهي في الـsitemap. بنقرا المدمج لو الأساسي
     ما لقاش القطعة. */
  const findIn = function (doc) {
    if (!doc || !Array.isArray(doc.brands)) return null;
    let arN = '', enN = '';
    for (const b of doc.brands) {
      for (const m of (b.models || [])) {
        for (const pc of (m.pieces || [])) {
          if (partSlug(pc.en || pc.ar) === slug) { if (!arN) { arN = pc.ar || pc.en; enN = pc.en || pc.ar; } }
        }
      }
    }
    return arN ? doc : null;
  };
  if (!findIn(cat)) {
    try {
      const res = await mergedCatalogue(env, request, null);
      const doc = await res.json();
      if (findIn(doc)) cat = doc;
    } catch (e) {}
  }
  if (!cat || !Array.isArray(cat.brands)) return null;
  let arName = '', enName = '', models = [];
  for (const b of cat.brands) {
    for (const m of (b.models || [])) {
      for (const pc of (m.pieces || [])) {
        if (partSlug(pc.en || pc.ar) !== slug) continue;
        if (!arName) { arName = pc.ar || pc.en; enName = pc.en || pc.ar; }
        models.push({ b: b, m: m });
      }
    }
  }
  if (!arName) return null;
  const copy = PART_COPY[slug];
  const line = copy ? copy[1] : 'قطعة من قطع الحماية الداخلية اللي بتركب على المقاس، والقطع بتختلف من موديل لموديل.';
  const uniq = [];
  const seen = {};
  for (const x of models) { if (seen[x.m.id]) continue; seen[x.m.id] = 1; uniq.push(x); }
  const sample = uniq.slice(0, 12).map(function (x) {
    return '<li><a href="/brands/' + encodeURIComponent(x.b.id) + '/' + encodeURIComponent(x.m.id) + '">' +
      esc((x.b.ar || x.b.name || '') + ' ' + (x.m.name || '')) + '</a></li>';
  }).join('');
  const body = '<article class="guide"><h1>' + esc(arName) + '</h1>' +
    '<p>' + esc(line) + '</p>' +
    '<h2>بتتحمي من إيه؟</h2>' +
    '<p>القطعة دي بتتحمي بفيلم TPU شفاف، ١٨٠ ميكرون، بمعالجة ذاتية للخدوش السطحية: الخدش الخفيف بيرجع يختفي مع الوقت والحرارة. الفيلم مقصوص بالماكينة على الموديل والسنة، ومش بيغيّر شكل الجزء.</p>' +
    '<h2>فين بتتركب؟</h2>' +
    '<p>' + esc(arName) + ' من الأجزاء اللي بتتلمس كل يوم جوه الكابينة. صفحة موديلك في الكتالوج بتقولك القطع اللي بتتركب على عربيتك بالظبط.</p>' +
    '<h2>موجودة في كام موديل؟</h2>' +
    '<p>القطعة دي موجودة في <b>' + uniq.length + '</b> موديل من الكتالوج.</p>' +
    (sample ? '<ul class="part-models">' + sample + '</ul>' : '') +
    '<p><a class="btn btn-primary" href="/models">شوف الكتالوج كله</a> <a class="btn" href="/screens">كل صفحات القطع</a></p>' +
    '</article>';
  return {
    title: arName + ' — حماية داخلية مقصوصة | إن شيلد',
    desc: 'حماية ' + arName + ' بفيلم TPU مقصوص على مقاس الموديل. موجودة في ' + uniq.length + ' موديل في كتالوج إن شيلد.',
    titleEn: enName + ' protection — InShield',
    descEn: 'Pre-cut TPU protection for the ' + enName + ', available for ' + uniq.length + ' models.',
    body: body
  };
}

async function guidePage(env, request, url, path) {
  const gm = await guideMapFor(env);
  let base = gm.map[path.replace(/^\//, '')];
  /* صفحات السيو (٢٢ صفحة): نص جاهز في assets/data/seo-pages.json بنفس قالب
     الأدلة — عنوان ووصف وh1 وجسم لكل صفحة. */
  if (!base) {
    const sp = SEO_PAGES[path];
    if (sp && sp.html) base = { title: sp.title, desc: sp.desc, body: '<article class="guide">' + sp.html + '</article>', titleEn: sp.title, descEn: sp.desc, bodyEn: '<article class="guide">' + sp.html + '</article>' };
  }
  if (!base && path.indexOf('/parts/') === 0) base = await partsGuide(env, request, path);
  if (!base) return new Response('Not found', { status: 404 });
  /* الميتا (العنوان والوصف) اللي بتتعدّل من اللوحة بتغلب اللي مكتوب في الكود. */
  const g = Object.assign({}, base);
  const gMeta = await pageMetaOverrides(env, pgKeyForPath(path));
  if (gMeta) {
    if (gMeta.title) g.title = gMeta.title;
    if (gMeta.desc) g.desc = gMeta.desc;
    if (gMeta.titleEn) g.titleEn = gMeta.titleEn;
    if (gMeta.descEn) g.descEn = gMeta.descEn;
  }
  BANNER_DOC = await readBanners(env);
  try { BA_DOC = await readBeforeAfter(env); } catch (e) { BA_DOC = null; }
  SECTION_DOC = await readSections(env);
  try { CHROME_DOC = await readChromeLive(env); } catch (e) { CHROME_DOC = null; }
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
  let html = await assetRes.text();
  const before = html;
  html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
  /* علامة الصفحة: عليها بيتمسك تعديل النصوص من اللوحة (worker/pages.js). */
  const pgKey = pgKeyForPath(path);
  /* الزائر اللي على إنجليزي: جسم إنجليزي لو الصفحة ليها نسخة، وإلا الصفحة
     كلها عربي (عنوان ولغة واتجاه) بدل عنوان إنجليزي وجسم عربي. */
  const en = wantsEn(request) && !!g.bodyEn;
  const gBodySrc = en ? g.bodyEn : g.body;
  let gBody = pgKey ? gBodySrc.replace('<article class="guide">', '<article class="guide" data-pg="' + pgKey + '">') : gBodySrc;
  /* صور اتبدلت من اللوحة: بنبدّل المسار القديم بالجديد في نفس المكان. */
  try {
    const over = await readImageOverrides(env);
    const keys = Object.keys(over);
    for (const k of keys) {
      if (gBody.indexOf(k) < 0) continue;
      gBody = gBody.split(k).join(over[k]);
    }
  } catch (e) {}
  /* صفحة الفيلم دليل، مش سكشن: زرار «احجز معاد» بيتحط هنا جانب زرار الواتساب
     اللي في نص الصفحة (طلب محمود، ١ يناير). */
  if (path === '/material' && gBody.indexOf('</article>') > 0) {
    gBody = gBody.replace('</article>', '<p class="scr-book-row"><a class="scr-book" href="/book">' + (en ? 'Book an appointment' : 'احجز معاد') + '</a></p></article>');
  }
  html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + gBody + '</section>');
  /* عنوان h1 واحد في الصفحة: الهوم بيتخفي، بس عنوانه البطل بيفضل في الـbytes.
     بنحوّله لـdiv زي ما بنعمل في صفحات الموديل، عشان أول h1 اللي جوجل بيقراه
     في صفحة الدليل يبقى عنوان الدليل مش شعار الموقع. */
  html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
  if (html === before) {
    return new Response('guide shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
  }
  const rmap = await routeMapTagFor(env, request, {});
  if (rmap && html.indexOf('id="route-map"') < 0) html = html.replace('</body>', rmap + '\n</body>');
  const articleLd = {
    '@context': 'https://schema.org',
    /* الدلائل مقالات؛ الصفحات التعريفية (/about و/privacy و/terms) بتتبني
       من نفس القالب بس مش مقال: Article عليها بيقول لجوجل حاجة مش صحيحة. */
    '@type': (/^\/(about|privacy|terms)$/.test(path)) ? (/^\/about$/.test(path) ? 'AboutPage' : 'WebPage') : 'Article',
    headline: (en && g.titleEn) || g.title,
    description: (en && g.descEn) || g.desc,
    inLanguage: en ? 'en' : 'ar',
    mainEntityOfPage: url.origin + path,
    datePublished: g.datePublished || '2026-12-15',
    dateModified: g.dateModified || '2026-12-19',
    author: { '@type': 'Organization', name: 'InShield', url: url.origin + '/' },
    publisher: { '@type': 'Organization', name: 'InShield', url: url.origin + '/' }
  };
  /* فتات الخبز في الـschema بس للصفحات اللي معرّفة سلسلتها (crumbs).
     الباقي زي ما هو، من غير ما نضيف مسار مش ظاهر على الصفحة. */
  let jsonld = ldScript(articleLd);
  /* أسئلة شائعة: FAQPage في الـschema بس لما الصفحة فيها أسئلة فعلاً. */
  const faqSrc = (en && Array.isArray(g.faqEn) && g.faqEn.length) ? g.faqEn : g.faq;
  if (Array.isArray(faqSrc) && faqSrc.length) {
    jsonld += '\n' + ldScript({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqSrc.map(function (f) {
        return {
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a }
        };
      })
    });
  }
  if (Array.isArray(g.crumbs) && g.crumbs.length) {
    jsonld += '\n' + ldScript({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: g.crumbs.map((c, i) => ({
        '@type': 'ListItem', position: i + 1, name: c.name, item: url.origin + c.path
      }))
    });
  }
  if (en) html = html.replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">');
  const head = {
    title: (en && g.titleEn) || g.title,
    desc: (en && g.descEn) || g.desc,
    image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg',
    jsonld: jsonld
  };
  return new Response(injectHead(html, head, url.origin + path, false), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' }
  });
}

function isRoutePath(path) {
  const parts = path.split('/').filter(Boolean);
  const head = parts[0] || '';
  if (!head) return false;
  const h = head.toLowerCase();
  if (SECTIONS.indexOf(h) > -1 || h === 'years' || h === 'brands') return true;
  /* /<brand>/<model>: الشكل القديم اللي كان بيرجع 404. بيدخل serveRoute اللي
     بيحوّله 301 على /brands/<brand>/<slug>. أي مسار تاني من جزئين بيرجع
     صفحة 404 بتصميمنا بدل ملف مش موجود. */
  return parts.length === 2 && /^[a-z0-9-]+$/.test(h);
}

/* ---------------- عدّاد استهلاكنا ----------------
   كلاودفلير مش بتدّي الوركر عدّاده، فبنعدّ بنفسنا: كل نداء بيتحسب هنا في
   الذاكرة، وبيتجمّع ويتشحن للـDurable Object كل FLUSH_EVERY نداء بدل كل نداء،
   عشان القياس نفسه ما يبقاش حمل. الرقم ده بيقيس اللي كودنا بيطلبه، مش فاتورة
   كلاودفلير: قراية KV جوّه نافذة الـcacheTtl مش بتتحسب قراية عندهم، فعدّادنا
   بيكبّرها. علاقته بالحقيقة: حد أقصى واتجاه، مش فاتورة. */
const USAGE = { worker: 0, kv_read: 0, kv_write: 0, pending: 0 };
let METERED = null;
const FLUSH_EVERY = 25;

function wrapKV(binding) {
  if (!binding) return binding;
  return new Proxy(binding, {
    get(target, prop) {
      const v = target[prop];
      if (typeof v !== 'function') return v;
      if (prop === 'get') return function (...a) { USAGE.kv_read++; return v.apply(target, a); };
      if (prop === 'put') return function (...a) {
        USAGE.kv_write++;
        /* القراية بعد الكتابة لازم تشوف الجديد، مش اللي في الكاش. */
        kvMemBust(a[0]);
        const p = v.apply(target, a);
        return (p && typeof p.then === 'function') ? p.then(function (r) { kvMemBust(a[0]); return r; }) : p;
      };
      if (prop === 'delete') return function (...a) {
        kvMemBust(a[0]);
        const p = v.apply(target, a);
        return (p && typeof p.then === 'function') ? p.then(function (r) { kvMemBust(a[0]); return r; }) : p;
      };
      return v.bind(target);
    }
  });
}

function utcDay() { return new Date().toISOString().slice(0, 10); }

function flushUsage(env, ctx) {
  USAGE.pending++;
  if (USAGE.pending < FLUSH_EVERY || !env.VIEWS) return;
  const d = utcDay();
  const body = JSON.stringify({ d: d, worker: USAGE.worker, kv_read: USAGE.kv_read, kv_write: USAGE.kv_write });
  USAGE.worker = 0; USAGE.kv_read = 0; USAGE.kv_write = 0; USAGE.pending = 0;
  /* أي فشل هنا بيتاكل بصمت: العدّاد عمره ما يكسر صفحة. */
  try {
    const p = env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/meter', { method: 'POST', body: body, headers: { 'content-type': 'application/json' } }).catch(function () {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
  } catch (e) { /* ignore */ }
}

async function handleRequest(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    /* كل نداء = طلب واحد عند كلاودفلير. بنعدّه هنا، والشحن بيتجمّع. */
    USAGE.worker++;
    if (env.CATALOGUE_KV) {
      if (!METERED || METERED.raw !== env.CATALOGUE_KV) METERED = { raw: env.CATALOGUE_KV, wrapped: wrapKV(env.CATALOGUE_KV) };
      env = Object.assign({}, env, { CATALOGUE_KV: METERED.wrapped });
    }
    try { flushUsage(env, ctx); } catch (e) { /* never break a page */ }
    /* ذاكرة الطلب الواحد: نفس المستند بيتقرا مرة واحدة مهما اتطلب كام مرة. */
    const memo = {};
    /* مسارات قديمة أو قصيرة: /cars هي نفس صفحة الموديلات، و/guides فهرس الأدلة. */
    if (path === '/cars' || path === '/cars/') return new Response(null, { status: 301, headers: { location: '/models', 'cache-control': 'no-store' } });
    if (path === '/guides' || path === '/guides/') return guidesIndexShell(env, request, url);
    /* وضع الصيانة: الزوار بيشوفوا رسالة، واللوحة والـAPI والأصول شغالين عادي
       عشان صاحب الموقع يقدر يطفي الوضع من جوه. */
    if (!/^\/(admin|api|assets|admin-[A-Za-z0-9-]+\.js|track\.js|book\.js|screens\.js|robots\.txt|sitemap\.xml|favicon)/.test(path)) {
      try {
        const st = await maintenanceGet(env);
        if (st && st.on) {
          return new Response(maintenancePage(st.msg, /(^|\/)en(\/|$)/.test(path)), {
            status: 503,
            headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '3600' }
          });
        }
      } catch (e) {}
    }
    /* أي طلب جاي على http بيتحول لـhttps بـ308 دائم، بنفس المسار والاستعلام. */
    const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).toLowerCase();
    if (proto === 'http') {
      const httpsUrl = new URL(request.url);
      httpsUrl.protocol = 'https:';
      return new Response(null, { status: 308, headers: { location: httpsUrl.toString(), 'cache-control': 'public, max-age=3600' } });
    }
    try {
      /* معاينة النصوص: الصفحة بتطلب التعديلات بالتوكن بتاعها. التوكن سرّي
         ومؤقت (٦ ساعات)، والرد مش بيتخزن. */
      if (path.indexOf('/api/tx-preview/') === 0) {
        const tok = path.slice('/api/tx-preview/'.length);
        const doc = await readTextPreview(env, tok);
        return jsonResp(doc && doc.items ? { ok: true, items: doc.items } : { ok: false, items: {} }, doc ? 200 : 404, { 'cache-control': 'no-store' });
      }
      if (path === '/api/warranty/check') return await warrantyCheckApi(request, env);
      /* شهادة نموذجية بنفس شكل شهادة العميل، للعرض والاختبار من صفحة الفحص.
         مفيش أي لينك ليها في الموقع. */
      if (path === '/api/warranty/sample') {
        const sw = warrantyWindow(SAMPLE_REC.at, cairoToday());
        return jsonResp({ ok: true, found: true, cert: '/cert-sample.pdf',
          view: certViewHtml(SAMPLE_REC, sw, SAMPLE_REC.num) });
      }
      if (path === '/api/cert.pdf') return await certPdfResponse(env, url, request);
      if (path === '/cert-sample.pdf') return await certSampleResponse(env, request);
      if (path === '/contact-links.js') {
        return new Response(CONTACT_LINKS_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=600' } });
      }
      if (path === '/cert-draw.js' || path === '/cert-boot.js') {
        return new Response(CERT_BOOT_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=600' } });
      }
      if (path === '/assets/data/prices.json') {
        const pd = await readPrices(env);
        return new Response(JSON.stringify({ handles: pd.handles || {}, allOff: !!pd.allOff }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' } });
      }
      /* خيارات الحجز للفورم: الأيام المتاحة والباقات وأماكن التركيب. أسماء بس،
         مفيش سعر واحد طول ما الأسعار مقفولة. */
      if (path === '/api/book-options') {
        const days = Number(url.searchParams.get('days')) || 0;
        const opt = await bookOptions(env, days, request);
        return new Response(JSON.stringify(opt), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      }
      /* التحقق من كود الكوبون قبل ما الطلب يتبعت. */
      if (path === '/api/coupon') {
        const r = await publicCoupon(env, url.searchParams.get('code') || '');
        return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (path.startsWith('/api/admin/')) return await api(request, env, url, ctx);
      if (path === '/api/order' && request.method === 'POST') return await publicOrder(request, env, clientIp(request), ctx);
      if (path === '/api/view' && request.method === 'POST') return await recordView(request, env, ctx);
      /* نقرة على واتساب. مفيش أي بيانات عن الشخص: ماركة وموديل الصفحة وبس،
         زي عدّاد الفتح بالظبط. وأي فشل هنا بيترجع 204 برضه — النقرة بتكمل. */
      if (path === '/api/tap' && request.method === 'POST') {
        try {
          const body = (await request.text() || '').slice(0, 200);
          const q = new URLSearchParams(body);
          if (env.VIEWS) {
            const d = utcDay();
            const u2 = 'https://views/tap?d=' + d + '&b=' + encodeURIComponent((q.get('b') || '').slice(0, 60)) + '&m=' + encodeURIComponent((q.get('m') || '').slice(0, 80));
            const pr = env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch(u2, { method: 'POST' }).catch(function () {});
            if (ctx && ctx.waitUntil) ctx.waitUntil(pr);
          }
        } catch (e) { /* never break anything */ }
        return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
      }
      /* ملف تأكيد ملكية الموقع في Search Console. جوجل طالب المسار ده بالحرف
         في جذر الموقع، والملف نفسه في assets/ عشان الوركفلو بينسخ assets كلها
         لـdist - مفيش ملف جديد في الجذر محتاج خطوة نسخ زيادة. */
      if (path === '/googleff99a0882e0c6932.html') {
        return await env.ASSETS.fetch(new Request(new URL('/assets/googleff99a0882e0c6932.html', url), { headers: request.headers }));
      }
      /* فروق اللوحة المنشورة، للقراءة بس. دي نفس الحاجة اللي الموقع بيعرضها،
         فمفيش حاجة خاصة هنا؛ وبتتقرا عشان تنكتب في الريبو كنسخة دائمة. */
      if (path === '/api/published' && request.method === 'GET') {
        const pub = await readPublished(env);
        return new Response(JSON.stringify(pub), {
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }
        });
      }
      /* سكربت اللوحة كملف، عشان سياسة المحتوى تفضل ضيقة على مسار الإدارة كمان. */
      if (path === '/admin-cat.js' || path === '/admin-book2.js') {
        return new Response(path === '/admin-cat.js' ? CAT_JS : BOOK2_JS, {
          headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' }
        });
      }
      if (path === '/admin-inline.js') {
        return new Response(INLINE_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=600' } });
      }
      if (path === '/admin-login.js' || path === '/admin-panel.js' || path === '/admin-orders.js' || path === '/admin-seo.js' || path === '/admin-ops.js' || path === '/admin-stats.js' || path === '/admin-stock.js' || path === '/admin-book.js' || path === '/admin-parts.js') {
        return new Response(path === '/admin-login.js' ? LOGIN_JS : (path === '/admin-orders.js' ? ORDERS_JS : (path === '/admin-seo.js' ? SEO_JS : (path === '/admin-ops.js' ? OPS_JS : (path === '/admin-stats.js' ? STATS_JS : (path === '/admin-stock.js' ? STOCK_JS : (path === '/admin-book.js' ? BOOKADMIN_JS : (path === '/admin-parts.js' ? PARTS_JS : PANEL_JS))))))), {
          headers: {
            'content-type': 'application/javascript; charset=utf-8',
            'cache-control': 'no-store',
            'x-robots-tag': 'noindex, nofollow'
          }
        });
      }
      if (path === '/admin' || path === '/admin/' || path === '/admin/index.html') {
        /* الباب اللي بيوصل للنشر. محاولات الدخول القديمة (Basic) بتتحسب فشل
           وبتتقفل بعد حد، والزائر العادي اللي بيفتح اللوجين مش محاولة فاشلة. */
        const adminIp = clientIp(request);
        const adminKey = 'lock:admin:' + adminIp;
        /* صفحة الدخول بتتفتح دايمًا. القفل بيتطبّق على محاولة الدخول نفسها،
           عشان مايحصلش إن صاحب الحساب يفتح /admin ويلاقي صفحة قفل بدل الفورم. */
        if (request.headers.get('authorization')) {
          noteFail(adminIp);
          await noteSharedFail(env, adminKey);
          return new Response(loginPage(), {
            status: 401,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
              'x-frame-options': 'DENY',
              'x-robots-tag': 'noindex, nofollow',
              'referrer-policy': 'same-origin'
            }
          });
        }
        const session = await sessionFrom(request, env);
        const html = session ? panelPage(PERMS) : loginPage();
        /* من غير كوكي: الصفحة بتترجع 401 مع فورم الدخول، فالزائر بيشوف الفورم
           والسكانر بيعرف إن المسار مقفول مش مفتوح. */
        return new Response(html, {
          status: session ? 200 : 401,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'x-frame-options': 'DENY',
            'x-robots-tag': 'noindex, nofollow',
            'referrer-policy': 'same-origin'
          }
        });
      }
      if (path === '/theme.css') return await themeStyles(env, request);
      if (path === '/fonts.css') return await fontStyles(env, request);
      /* robots وsitemap بيتولدوا من نفس الكتالوج اللي الموقع بيعرضه، فمستحيل
         يفرقوا عنه: موديل يتضاف في اللوحة يظهر في الخريطة من غير ديبلوي. */
      if (path === '/favicon.ico') return await faviconIco(env, request);
      if (path === '/robots.txt') return robotsTxt(url);
      if (path === '/sitemap.xml') return await sitemapXml(env, request, url, memo);
      /* الرئيسية بتتبني من قايمة الأقسام، والفالباك جواها. */
      /* صفحات الأدلة والصفحات التعريفية: نفس الـshell، عنوان ووصف مكتوبين،
         وبودي ثابت. مفيش أي مسار موجود بيتغير. */
      if (path.indexOf('/guides/') === 0 || path.indexOf('/parts/') === 0 || path === '/about' || path === '/privacy' || path === '/terms' || (SEO_PATHS && SEO_PATHS[path])) {
        const gm = await guideMapFor(env);
        const to = gm.redirects[path];
        if (to && to !== path) return Response.redirect(url.origin + to, 301);
        /* صفحات السيو ممكن تكون في الملف من غير ما يتحمّل في وقت البناء،
           فبنحاول على أي مسار بسيط — guidePage بترجّع 404 لو مش معروفة. */
        if (gm.paths.indexOf(path) > -1 || path.indexOf('/parts/') === 0 || (SEO_PATHS && SEO_PATHS[path])) {
          const gres = await guidePage(env, request, url, path);
          if (gres && gres.status !== 404) return gres;
        }
      }
      if (path === '/' || path === '/index.html') return await withSeoStatic(env, request, await homePage(env, request, path, memo));
      /* صفحة فحص الضمان: صفحة عامة، بنفس الهيدر والفوتر. السكربت بتاعها ملف
         منفصل عشان سياسة المحتوى ما بتسمحش بسكربت جوّه الصفحة. */
      /* شهادة الضمان للعميل: صفحة مفتوحة، بس محمية بتوقيع اللينك. */
      if (path === '/cert' && request.method === 'GET') {
        const id = String(url.searchParams.get('id') || '');
        const tok = String(url.searchParams.get('t') || '');
        const okTok = id && tok ? await certTokenOk(env, id, tok) : false;
        if (!okTok) return new Response(plainPage('الشهادة مش موجودة', 'اللينك ده مش صالح. اطلب مننا لينك جديد.', ''), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
        const items = await warrantyList(env);
        const rec = items.filter(function (x) { return String(x.id) === id; })[0];
        if (!rec) return new Response(plainPage('الشهادة مش موجودة', 'مفيش سجل بالرقم ده.', ''), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
        const win = warrantyWindow(rec.at ? String(rec.at).slice(0, 10) : '', cairoToday());
        const num = String(warrantyNum(rec) || '');
        const pdf = '/api/cert.pdf?id=' + encodeURIComponent(id) + '&t=' + tok;
        const body = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
          + '<meta name="viewport" content="width=device-width,initial-scale=1">'
          + '<title>شهادة ضمان InShield</title><meta name="robots" content="noindex,nofollow">'
          + '<style>body{margin:0;background:#f5f7f5;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;padding:14px}'
          + '.bar{display:flex;gap:10px;justify-content:center;margin:0 auto 14px;max-width:560px}'
          + '.bar a{flex:1;text-align:center;text-decoration:none;padding:14px;border-radius:12px;font-weight:700;background:#8CC63E;color:#111}'
          + '.bar a.ghost{background:#fff;border:1px solid #d8d8d8;color:#222}'
          + CERT_VIEW_CSS + '</style></head><body>'
          + '<div class="bar"><a href="' + pdf + '">نزّل الشهادة PDF</a><a class="ghost" href="https://inshieldprotection.com/warranty">افحص الضمان</a></div>'
          + certViewHtml(Object.assign({}, rec, { num: num }), win, num)
          + '</body></html>';
        return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, max-age=0', 'x-robots-tag': 'noindex, nofollow' } });
      }
      if (path === '/book') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
        let html = await assetRes.text();
        const before = html;
        html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
        let bfExtra = [];
        try { bfExtra = await bookFieldsList(env); } catch (e) { bfExtra = []; }
        html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + bookBody(wantsEn(request), bfExtra) + '</section>');
        html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
        if (html === before) return new Response('book shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
        html = html.replace('<html', '<html data-static-page="1"');
        html = shellLang(html, wantsEn(request));
        if (html.indexOf('/book.js') < 0) html = html.replace('</body>', '<script src="/book.js?v=2" defer></script></body>');
        /* الأيام المتاحة والباقات وأماكن التركيب على نفس الفورم (المرحلة و). */
        if (html.indexOf('/assets/js/book-avail.js') < 0) html = html.replace('</body>', '<script src="/assets/js/book-avail.js?v=2" defer></script></body>');
        return new Response(injectHead(html, {
          title: wantsEn(request) ? 'Book a fitting - InShield' : 'احجز تركيب - InShield',
          desc: wantsEn(request) ? 'Send the car and your number and we call you back to confirm.' : 'اكتب عربيتك ورقمك وإحنا بنكلمك نأكد اليوم والسعر.',
          image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg'
        }, url.origin + '/book', false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' } });
      }
      if (path === '/warranty') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
        let html = await assetRes.text();
        const before = html;
        html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
        html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + warrantyCheckBody(wantsEn(request)) + '</section>');
        html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
        if (html === before) return new Response('warranty shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
        html = html.replace('<html', '<html data-static-page="1"');
        html = shellLang(html, wantsEn(request));
        /* ستايل الشهادة اللي بتظهر بعد الفحص. بيتحط في رأس الصفحة نفسها
           عشان مايحتاجش ملف CSS جديد ولا نسخة جديدة من styles.css. */
        html = html.replace('</head>', '<style>' + CERT_VIEW_CSS + '</style></head>');
        if (url.searchParams.get('sample') === '1') {
          html = html.replace('id="wcres"', 'id="wcres" data-sample="1"');
        }
        if (html.indexOf('/contact-links.js') < 0) html = html.replace('</body>', '<script src="/contact-links.js"></script></body>');
        html = html.replace('</body>', '<script src="/warranty-check.js" defer></script></body>');
        return new Response(injectHead(html, {
          /* عنوان التاب بلغة الصفحة: في وضع EN كان بيفضل عربي. */
          title: wantsEn(request) ? 'Warranty check | InShield' : 'فحص الضمان | InShield',
          desc: wantsEn(request) ? 'Type your plate or phone number to see the warranty record of your interior protection kit.' : 'اكتب رقم لوحتك أو تليفونك وشوف سجل ضمان كيت الحماية الداخلي بتاعك.',
          image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg'
        }, url.origin + '/warranty', false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' } });
      }
      if (path === '/garage' || path === '/garage/') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
        let html = await assetRes.text();
        const before = html;
        html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
        html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page"><div data-pg="garage">' + garageBody(wantsEn(request)) + '</div></section>');
        html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
        if (html === before) return new Response('garage shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
        html = html.replace('<html', '<html data-static-page="1"');
        html = shellLang(html, wantsEn(request));
        /* index.html بيحمّل garage.js أصلاً، فالسطر ده كان بيحمّله مرتين. */
        /* garage.js مبقى موجود كأصل — شيلنا الوسم من index.html، فمفيش 404 كل تحميل. */
        if (html.indexOf('/contact-links.js') < 0) html = html.replace('</body>', '<script src="/contact-links.js"></script></body>');
        return new Response(injectHead(html, {
          title: wantsEn(request) ? 'Garage | InShield' : 'الجراج | InShield',
          desc: wantsEn(request) ? 'The cars you saved in this browser, each with a link to its kit page.' : 'العربيات اللي حفظتها في متصفحك، كل واحدة بلينك صفحة الكيت بتاعها.',
          image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg'
        }, url.origin + '/garage', false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' } });
      }
      {
        const screenMatch = path.match(/^\/screens\/([^/]+)\/([^/]+)\/?$/);
        if (path === '/screens' || path === '/screens/' || screenMatch) {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
        let html = await assetRes.text();
        const before = html;
        html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
        let doc = { cards: [] };
        try {
          const jr = await env.ASSETS.fetch(new Request(new URL('/assets/data/screen-cards.json', request.url).toString()));
          if (jr.ok) doc = await jr.json();
        } catch (e) { doc = { cards: [] }; }
        /* تعديلات اللوحة على القسم: موديل مخفي بيطلع 404 لصفحته وبيختفي من
           القايمة، والرسمة المرفوعة بترجّح على مانيفست الريبو. */
        const scrOver = await readScreensOver(env);
        doc = applyOverlay(doc, scrOver);
        let one = null;
        if (screenMatch) {
          const sb = decodeURIComponent(screenMatch[1]);
          const sm = decodeURIComponent(screenMatch[2]);
          /* عنوان قديم فيه سنين غلط: تحويل دائم للعنوان الصح، والكارت نفسه
             بيتجاب بالـmodelId الأصلي. */
          const canon = screenSlug(sb, sm);
          const raw = screenRawId(sm);
          one = (doc.cards || []).filter(function (c) { return c.brand === sb && (c.modelId === sm || c.modelId === raw); })[0] || null;
          /* مفيش كارت للموديل: 404 زي الأول. التحويل بيحصل بس لما الصفحة
             الصح موجودة فعلاً، عشان ما نعملش تحويل لصفحة مش موجودة. */
          if (!one) return new Response('404', { status: 404, headers: { 'cache-control': 'no-store' } });
          if (canon !== sm) {
            return new Response(null, { status: 301, headers: { location: '/screens/' + encodeURIComponent(sb) + '/' + encodeURIComponent(canon), 'cache-control': 'public, max-age=86400' } });
          }
        }
        /* القسم مستقل تمامًا: صورة الكارت من الكارت (image)، وصورة الصالون من
           الكارت (photo/interior)، والرسمة من مانيفست screens-drawings.json.
           مفيش أي قراءة من catalogue.json في المسار ده. */
        const drawFor = cardArtFn(doc), photoFor = null;
        /* مانيفست رسمات الشاشة/العدادات (مولّد الكروت). */
        let screenDraws = null;
        try { screenDraws = await assetJson(env, request, '/assets/data/screens-drawings.json'); } catch (e) { screenDraws = null; }
        if (screenDraws && scrOver && scrOver.draws) {
          for (const mid of Object.keys(scrOver.draws)) screenDraws[mid] = { src: '/assets/img/screens/' + scrOver.draws[mid].file + '?v=4' };
        }
        html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + (one ? screenItemBody(one, wantsEn(request), drawFor ? drawFor(one.modelId) : '', photoFor, screenDraws) : '<div data-pg="screens">' + screensBody(doc, wantsEn(request), drawFor, photoFor, screenDraws) + '</div>' + pianoCompareHtml(wantsEn(request) ? 'en' : 'ar')) + '</section>');
        html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
        if (html === before) return new Response('screens shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
        html = html.replace('<html', '<html data-static-page="1"');
        html = shellLang(html, wantsEn(request));
        if (html.indexOf('/contact-links.js') < 0) html = html.replace('</body>', '<script src="/contact-links.js"></script></body>');
        if (html.indexOf('/screens.js') < 0) html = html.replace('</body>', '<script src="/screens.js" defer></script></body>');
        html = html.replace('</head>', '<style>' + SCREENS_CSS + '</style></head>');
        const itemTitle = one
          ? ((one.brandName || one.brand) + ' ' + one.model + (wantsEn(request) ? ' screen protector | InShield' : ' حماية الشاشة | إن شيلد'))
          : (wantsEn(request) ? 'Screens & gauges | InShield' : 'الشاشات والعدادات | InShield');
        const itemDesc = one
          ? (wantsEn(request) ? 'Pre-cut TPU protector for the screen and the digital cluster of the ' + (one.brandName || one.brand) + ' ' + one.model + '.' : 'فيلم TPU مقصوص لحماية شاشة وعدادات ' + (one.brandName || one.brand) + ' ' + one.model + '.')
          : (wantsEn(request) ? 'Pre-cut TPU screen and gauge protection, cut to size for every model we cover, with the piano black. Pick your car and see the piece.' : 'حماية الشاشات والعدادات بفيلم TPU مقصوص على المقاس لكل موديل بنغطيه، مع البيانو بلاك. اختار عربيتك وشوف القطعة.');
        return new Response(injectHead(html, {
          title: itemTitle,
          desc: itemDesc,
          image: one && one.image ? (url.origin + one.image) : (url.origin + '/assets/img/og/inshield-share-1200x630.jpg')
        }, url.origin + (one ? ('/screens/' + one.brand + '/' + one.modelId) : '/screens'), false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' } });
        }
      }
      if (path === '/screens.js') {
        return new Response(SCREENS_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (path === '/garage.js') {
        return new Response(GARAGE_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (path === '/track.js') {
        const js = trackJs(SEO_DOC && SEO_DOC.track);
        if (!js) return new Response('', { status: 404, headers: { 'cache-control': 'no-store' } });
        return new Response(js, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (path === '/book.js') {
        return new Response(BOOK_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=600' } });
      }
      if (path === '/warranty-check.js') {
        return new Response(WARRANTY_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      /* قسم من اللوحة: /<slug>. بياخد أولوية على الملفات، ولو مفيش قسم بالاسم
         ده بنكمل عادي. القسم المخفي أو الفاضي مش بيتلاقى هنا، فبيرجع 404 من
         مسار الموقع العادي - مش صفحة فاضية. */
      /* صفحة عنصر: /<قسم>/<عنصر>. */
      {
        const parts = path.replace(/^\//, '').split('/');
        if (parts.length === 2 && parts[0] && parts[1]) {
          let sdoc2 = await readSections(env);
          let sec2 = sectionBySlug(sdoc2, parts[0]);
          let it2 = itemOfSection(sec2, parts[1]);
          if (!it2 && SECTIONS_FROM_MEMO) {
            sdoc2 = await readSectionsFresh(env);
            sec2 = sectionBySlug(sdoc2, parts[0]);
            it2 = itemOfSection(sec2, parts[1]);
          }
          if (sec2) {
            if (it2) {
              const en2 = wantsEn(request);
              const assetRes2 = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
              let h2 = await assetRes2.text();
              const before2 = h2;
              h2 = h2.replace('<section id="view-home">', '<section id="view-home" hidden>');
              h2 = h2.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + itemPageBody(sec2, it2, en2, await waDigits(env, request).catch(function () { return ''; }), url.origin) + '</section>');
              h2 = h2.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
              if (h2 !== before2) {
                h2 = h2.replace('<html', '<html data-static-page="1"');
                h2 = injectSectionNav(h2, sdoc2, en2);
                const t2 = en2 ? (it2.titleEn || it2.titleAr) : (it2.titleAr || it2.titleEn);
                return new Response(injectHead(h2, { title: t2 + ' | InShield', desc: String((en2 ? it2.lineEn : it2.lineAr) || '').slice(0, 155), image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg' }, url.origin + path, false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' } });
              }
            }
          }
        }
      }
      const seg = path.replace(/^\//, '');
      if (seg && seg.indexOf('/') === -1 && RESERVED_PATHS.indexOf(seg.toLowerCase()) === -1) {
        let sdoc = await readSections(env);
        let hitSec = sectionBySlug(sdoc, seg);
        if (!hitSec && SECTIONS_FROM_MEMO) {
          sdoc = await readSectionsFresh(env);
          hitSec = sectionBySlug(sdoc, seg);
        }
        if (hitSec) return await sectionPage(env, request, url, path, hitSec);
      }
      /* سجلات داخلية للشغل، مش للزوار: ما بتتخدمش على أي لينك حتى لو اتحطت في dist. */
      if (path === '/assets/data/year-spans-held.json' || path === '/assets/data/plate-rerender-queue.json') {
        return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
      }
      /* رسمة رفعها صاحب الموقع بإيده: نفس مسار التخزين بتاع اللوحة، وبادئة
         مختلفة عشان تتقرا وتتشال لوحدها. */
      if (path.startsWith('/assets/img/drawings/admin-') || path.startsWith('/assets/img/drawings/hand-')) return await serveKit(env, request, path);
      /* صور الصالون اللي بترفع من اللوحة بتتحفظ في التخزين، فبتتخدم من هناك
         لحد ما الديبلوي يشيلها. لو مش موجودة في التخزين بنروح للملف. */
      if (path.startsWith('/assets/img/interiors/admin-')) return await serveKit(env, request, path);
      /* صور السلايدر وسابقة الأعمال اللي بترفع من اللوحة بتتحفظ في التخزين،
         فبتتخدم من هناك زي صور الصالون. من غير السطرين دول الصورة بتوصل
         للموقع مكسورة لحد ما حد يعمل ديبلوي. */
      if (path.startsWith('/assets/img/hero/admin-')) return await serveKit(env, request, path);
      if (path.startsWith('/assets/media/admin-')) return await serveKit(env, request, path);
      if (path.startsWith('/assets/img/brands/admin-')) return await serveKit(env, request, path);
      /* بانرات رفعها من اللوحة: نفس التخزين، بادئة لوحدها. */
      if (path.startsWith('/assets/img/banners/admin-')) return await serveKit(env, request, path);
      /* رسمات قسم الشاشات المرفوعة من اللوحة: نفس التخزين. */
      if (path.startsWith('/assets/img/screens/admin-')) return await serveKit(env, request, path);
      /* لوجو مرفوع من اللوحة: بيتخدم مكان اللوجو الأصلي على نفس مساره. */
      if (LOGO_PATHS.indexOf(path) > -1) { const lo = await logoOverride(env); if (lo) return lo; }
      /* فيديوهات اللوحة (mp4/mov/webm) في R2 ببادئة v- — بتتخدم بنفس الدالة
         عشان الـRange يشتغل على الموبايل، من أي مسار اتحفظ عليه. */
      if (path.startsWith('/assets/media/v-') || path.startsWith('/assets/img/banners/v-') || path.startsWith('/assets/img/hero/v-')) return await serveKit(env, request, path);
      /* كاش الحافة لملفات البيانات المولّدة: الزيارة العادية بتتخدم من الكاش
         من غير أي قراءة من التخزين. الكاش بيتبني بالطلب الأول وبيفضل ١٠ دقايق،
         وأي حفظ من اللوحة بيظهر بعد ما ينتهي على الأكثر. طلب المعاينة (pv)
         عمره ما بيتخزن. */
      if (path.indexOf('/assets/data/') === 0 && request.method === 'GET' && !url.searchParams.get('pv')) {
        const hitOrBuild = await edgeDataCache(env, request, path, function () {
          if (path === '/assets/data/catalogue.json') return mergedCatalogue(env, request, memo);
          if (path === '/assets/data/brand-logos.json') return mergedBrandLogos(env, request, memo);
          if (path === '/assets/data/gallery.json') return mergedPublished(env, request, 'gallery', memo);
          if (path === '/assets/data/reviews.json') return mergedPublished(env, request, 'reviews', memo);
          if (path === '/assets/data/google-reviews.json') return mergedPublished(env, request, 'googleReviews', memo);
          if (path === '/assets/data/pages-manifest.json') return mergedPages(env, request, memo);
          return null;
        });
        if (hitOrBuild) return hitOrBuild;
      }
      if (path === '/assets/data/catalogue.json') return await mergedCatalogue(env, request, memo);
      if (path === '/assets/data/brand-logos.json') return await mergedBrandLogos(env, request, memo);
      if (path === '/assets/data/gallery.json') return await mergedPublished(env, request, 'gallery', memo);
      if (path === '/assets/data/reviews.json') return await mergedPublished(env, request, 'reviews', memo);
      /* الكروت: نفس الحكاية، ملف تاني بيقراه السكربت في المتصفح. */
      if (path === '/assets/data/google-reviews.json') return await mergedPublished(env, request, 'googleReviews', memo);
      if (path === '/assets/data/pages-manifest.json') return await mergedPages(env, request, memo);
      /* الصفحات بقت مسارات حقيقية: نفس الـshell بعنوان ووصف مكتوبين في الHTML. */
      if (request.method === 'GET' && isRoutePath(path)) return await serveRoute(env, request, url, memo);
      const res = await env.ASSETS.fetch(request);
      /* لينك غلط: صفحة الموقع نفسها مش صفحة بيضا. الأصول (صور، css، js)
         بترجع 404 فاضي زي ما هي. */
      /* مسار من غير امتداد = طلب صفحة، حتى لو الطالب مش متصفح (سكانر أو curl).
         الأصول (صور، css، js) بترجع 404 فاضي زي ما هي. */
      const looksLikePage = /\.(png|jpe?g|webp|gif|svg|ico|css|js|mjs|json|xml|txt|pdf|woff2?|ttf|mp4|webm)$/i.test(path) === false;
      if (res.status === 404 && looksLikePage &&
          ((request.headers.get('accept') || '').indexOf('text/html') !== -1 || request.headers.get('accept') === null || (request.headers.get('accept') || '').indexOf('*/*') !== -1)) {
        return await notFoundShell(env, request, url);
      }
      const out = new Response(res.body, res);
      out.headers.set('cache-control', cacheControlFor(path, url.search));
      return out;
    } catch (err) {
      const msg = (err && err.message) ? String(err.message) : 'unknown';
      /* مسارات اللوحة كلها بترجع JSON، فالخطأ المفاجئ لازم يرجع JSON كمان:
         اللوحة ما بتعرفش تقرا نص عادي، وبتعرض «النشر فشل» من غير السبب.
         الرسالة دي جاية من السيرفر، ومحدش بيشوفها غير بعد الجلسة. */
      if (path.startsWith('/api/admin/')) {
        /* تفاصيل الخطأ بتتسجل للمطور، واللي بيشوفه صاحب الحساب جملة يعرف يتصرف بيها. */
        console.error('admin route failed (' + path + '): ' + msg);
        return jsonResp({ ok: false, error: 'حصلت مشكلة والتغيير ما اتنشرش. جرّب تاني بعد شوية، ولو اتكرر قول لمحمود.' }, 500);
      }
      return new Response('Server error: ' + msg, { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
}


/* ---- نسخة احتياطية من حالة البانل، على فرع `backup` في جيت ----
   ليه هنا: توكن جيت موجود في الوركر أصلاً (اللوحة بتستخدمه)، وتوكن كلاودفلير
   مينفعش يتنقل لريبو تاني من غير ما حد يلزقه بإيده. النسخة على GitHub وKV على
   Cloudflare، فنظامين مختلفين.
   ليه فرع لوحده: أي push على main بيشغّل ديبلوي كامل، والنسخة كل ٦ ساعات.
   اللي بيتنسخ: المفاتيح اللي في القايمة دي وبس — مستحيل تدخل بيانات حساب أو
   كلمة مرور، لأنها مش في القايمة. القايمة نسخة من tools/backup/allowlist.json. */
const BACKUP_KEYS = ['published:v1', 'home:v1', 'home:lastgood', 'theme:live', 'fonts:live', 'texts:v1'];
/* سجل الضمان بيتخزن في التخزين بس، ومش داخل BACKUP_KEYS بالعمد: النسخة
   الاحتياطية بتروح على فرع في ريبو عام، واسم عميل وتليفونه مش مكانهم هناك. */
const WARRANTY_KEY = 'warranty:v1';

/* شهادة الضمان بالشكل اللي اتراجع واتوافق عليه ١٨ ديسمبر ٢٠٢٦: شريط أسود
   فيه الشعار، عنوان الشهادة، رقم الضمان في إطار متقطّع، بيانات العميل، قطع
   كأقراص، وشريط أخضر فيه المتبقي من الخمس سنين.
   قاعدة واحدة فوق كل ده: الشهادة دي بتاعة العميل، فمفيش فيها غير سجله هو -
   مفيش ملاحظات داخلية، ولا سجل تاني، ولا رقم إداري. والخانة الفاضية بتختفي
   بسطرها مش بتطبع عنوان من غير قيمة. */
function warrantyCertPage(rec, origin, certTok) {
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const v = function (x) { return String(x == null ? '' : x).trim(); };
  /* رقم الضمان: ثابت للسجل، مش بيتغير مع كل فتح. من الهاندل نفسه. */
  const num = warrantyNum(rec);
  const at = rec.at ? new Date(rec.at) : null;
  const fmt = function (d) { return d ? (String(d.getDate()).padStart(2, '0') + ' / ' + String(d.getMonth() + 1).padStart(2, '0') + ' / ' + d.getFullYear()) : ''; };
  /* المتبقي من الضمان: خمس سنين من تاريخ التركيب. */
  const left = warrantyLeft(rec) || '';
  const chips = v(rec.pieces).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
  const chipsCount = chips.length;
  const rows = [
    ['الاسم', v(rec.name), ''],
    ['العربية', v(rec.model), v(rec.model) ? '' : ''],
    ['رقم اللوحة', v(rec.plate), 'ltr'],
    ['تاريخ التركيب', fmt(at), 'ltr']
  ].filter(function (r) { return r[1]; }).map(function (r) {
    const extra = (r[0] === 'العربية' && chipsCount) ? '<i class="cnt">' + chipsCount + ' قطعة مقصوصة</i>' : '';
    return '<div class="row"><span class="k">' + e(r[0]) + '</span><span style="text-align:start"><b' + (r[2] ? ' dir="ltr"' : '') + '>' + e(r[1]) + '</b>' + extra + '</span></div>';
  }).join('');
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">' +
    '<title>شهادة ضمان — ' + e(v(rec.name)) + '</title><style>' +
    '*{box-sizing:border-box}body{margin:0;background:#eef2ef;font-family:"IBM Plex Sans Arabic",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;color:#12211a;padding:16px}' +
    '.card{max-width:430px;margin:0 auto;background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)}' +
    '.band{background:#0a0f0c;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}.band img{margin:0 auto}' +
    '.band img{height:44px;width:auto;display:block}' +
    '.pill{background:#17301f;color:#7ee2a1;border:1px solid #2b5c3c;border-radius:999px;font-size:12px;padding:6px 12px;white-space:nowrap}' +
    '.body{padding:18px 16px 0}' +
    'h1{font-size:25px;margin:0 0 6px;font-weight:800}' +
    '.sub{color:#4c6a58;font-size:13.5px;margin:0 0 16px}' +
    '.num{border:1.5px dashed #c9d9cf;border-radius:14px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}' +
    '.num b{font-size:30px;color:#1f8b45;letter-spacing:1px;font-weight:800}' +
    '.num span{color:#4c6a58;font-size:13px}' +
    '.row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #e8efe9}' +
    '.row .k{color:#4c6a58;font-size:13.5px}.row b{font-size:16px;font-weight:700}.row .cnt{display:block;font-style:normal;color:#7b9186;font-size:12px;margin-top:3px}' +
    '.pieces{margin:16px 0;border:1px solid #e3ece6;border-radius:14px;padding:12px}' +
    '.pieces h2{font-size:13px;margin:0 0 10px;color:#22392e;font-weight:700}' +
    '.chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '.chip{border:1px solid #dbe7df;border-radius:999px;padding:7px 12px;font-size:13px;color:#1d3527;background:#fff}' +
    '.left{background:#1f8b45;color:#fff;border-radius:14px;padding:16px;margin:16px 0 0}' +
    '.left .top{display:flex;align-items:center;justify-content:space-between;gap:10px}' +
    '.left .pct{font-size:30px;font-weight:800;line-height:1}' +
    '.left .rest{font-size:19px;font-weight:800;text-align:start}' +
    '.left .lbl{font-size:12.5px;opacity:.92;margin-top:4px}' +
    '.foot{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 16px 18px;font-size:12px;color:#4c6a58;line-height:1.8}' +
    '.foot b{color:#12211a;font-size:13px;white-space:nowrap}' +
    '.noprint{max-width:430px;margin:16px auto 0;text-align:center}.noprint button{font:inherit;padding:12px 22px;border-radius:12px;border:0;background:#1f8b45;color:#fff;font-weight:700;cursor:pointer}' +
    '@page{size:A4;margin:10mm}' +
    '@media print{html,body{background:#fff !important;padding:0 !important;margin:0 !important}' +
    'body>*:not(.card){display:none !important}' +
    '.card{box-shadow:none !important;max-width:100% !important;border-radius:0 !important;width:100% !important;margin:0 !important}' +
    '.noprint{display:none !important}}' +
    '</style></head><body>' +
    '<div class="card">' +
    '<div class="band"><span class="pill">ضمان 5 سنين</span><img src="' + e(origin) + '/assets/img/logo-lock.png" alt="InShield"><span style="width:' + '96' + 'px"></span></div>' +
    '<div class="body">' +
    '<h1>شهادة ضمان</h1><p class="sub">فيلم حماية داخلية — كيت مقصوص على مقاس العربية</p>' +
    '<div class="num"><b dir="ltr">' + e(num) + '</b><span>رقم الضمان</span></div>' +
    rows +
    (chips.length ? '<div class="pieces"><h2>القطع اللي اتركبت</h2><div class="chips">' + chips.map(function (c) { return '<span class="chip">' + e(c) + '</span>'; }).join('') + '</div></div>' : '') +
    (left ? '<div class="left"><div class="top"><div><div class="pct">' + left.pct + '%</div><div class="lbl">باقي من 5 سنين</div></div>' +
      '<div style="text-align:start"><div class="lbl">فاضل من الضمان</div><div class="rest">' + left.y + ' سنين و ' + left.m + ' شهر</div></div></div></div>' : '') +
    '</div>' +
    '<div class="foot"><b>InShield · إن شيلد</b><span>الضمان بيغطي عيب التركيب أو عيب الخامة. رقم العربية ورقم الضمان هما اللي بيتحققوا بيهم.</span></div>' +
    '</div><div class="noprint">' +
    '<button id="pdfbtn" type="button" onclick="window.print()" style="font:inherit;padding:12px 22px;border-radius:12px;border:0;background:#1f8b45;color:#fff;font-weight:700;cursor:pointer">حفظ الشهادة PDF</button>' +
    '<p class="muted" style="font-size:12px;color:#4c6a58;margin-top:8px">هتفتح شاشة الطباعة: اختار «حفظ PDF» أو «طبع»، والورقة A4 وبس الشهادة اللي هتطلع.</p>' +
    '<a id="pdflink" href="/api/cert.pdf?id=' + e(encodeURIComponent(String(rec.id || ''))) + '&t=' + e(certTok) + '" style="display:inline-block;margin-top:10px;padding:12px 22px;border-radius:12px;background:#12211a;color:#fff;font-weight:700;text-decoration:none">حفظ الشهادة PDF (ملف)</a>' +
    '<p class="muted" id="pdfnote" style="font-size:12px;color:#4c6a58;margin-top:6px">الزرار الغامق بينزّل الملف على طول. الزرار الأخضر للطباعة لو الملف مش عايز ينزل.</p></div>' +
    '</body></html>';
}

/* رقم الضمان والمتبقي منه: مصدر واحد، الصفحة والقايمة بياخدوا منه. */
/* رقم الضمان: ستة أرقام. السجلات القديمة اتطبع عليها رقم محسوب من الـid
   (دالة hash)، والرقم ده مينفعش يتغير - الشهادة في إيد العميل. فلو السجل
   شايل num بنستخدمه زي ما هو، ولو مش شايل (سجل قديم) بنحسب نفس الرقم القديم
   بالحرف. السجلات الجديدة بتاخد رقم متسلسل من العدّاد، مش من الـhash. */
function warrantyNum(rec) {
  const stored = rec && rec.num != null ? String(rec.num).trim() : '';
  if (/^\d{6}$/.test(stored)) return stored;
  let h = 0;
  const str = String(rec.id || rec.name || '');
  for (let k = 0; k < str.length; k++) h = (h * 31 + str.charCodeAt(k)) % 900000;
  return String(100000 + h);
}
/* أول رقم في السلسلة الجديدة: بيكمّل من أكبر رقم موجود في السجل، ومبيقلّش
   عن ٣٤١٣١٢ اللي اتكتب على الشهادة اللي شافها. الرقم المتسلسل بيتخزن في
   KV لوحده، فالرقم اللي اتمسح سجله مبيترجعش يتوزع على حد تاني. */
async function warrantyNextNum(env, items) {
  let seq = 0;
  try {
    const raw = await env.CATALOGUE_KV.get('warranty:seq');
    const n = parseInt(String(raw || ''), 10);
    if (isFinite(n) && n > seq) seq = n;
  } catch (e) {}
  /* السلسلة الجديدة بتبدأ من ٣٤١٣١٢ اللي اتكتب على الشهادة، مش من أكبر رقم
     قديم محسوب - الأرقام القديمة محسوبة بالـhash ومش سلسلة. والرقم اللي
     مستخدم في أي سجل بيتخطّى، فالرقم مبيتوزّعش مرتين. */
  const used = {};
  (items || []).forEach(function (x) { used[String(warrantyNum(x))] = 1; });
  let next = Math.max(seq, 341312) + 1;
  while (used[String(next)]) next++;
  try { await env.CATALOGUE_KV.put('warranty:seq', String(next)); } catch (e) {}
  return String(next);
}

/* تثبيت أرقام السجلات القديمة: السجل اللي اتطبع له رقم محسوب (من غير num
   متخزن) بيثبت نفس الرقم اللي اطبع عليه - مبيتغيّرش، لأن الشهادة في إيد
   العميل. بتحصل مرة واحدة، بعلم في التخزين، ومحسوبة في الذاكرة بعد كده. */
const WARRANTY_NUM_FLAG = 'warranty:numbered:v1';
let warrantyNumMem = null;
async function warrantyNumberOnce(env, items) {
  if (warrantyNumMem) return warrantyNumMem;
  const flag = await kvJson(env, WARRANTY_NUM_FLAG);
  if (flag && flag.done) { warrantyNumMem = flag; return flag; }
  if (!env.CATALOGUE_KV) return null;
  let numbered = 0, kept = 0;
  (items || []).forEach(function (r) {
    if (!r) return;
    if (/^\d{6}$/.test(String(r.num || '').trim())) { kept++; return; }
    r.num = warrantyNum(r);
    numbered++;
  });
  if (numbered) {
    await env.CATALOGUE_KV.put(WARRANTY_KEY, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: items }));
    kvMemBust(WARRANTY_KEY);
  }
  const report = { done: true, at: new Date().toISOString(), numbered: numbered, kept: kept, total: (items || []).length };
  await env.CATALOGUE_KV.put(WARRANTY_NUM_FLAG, JSON.stringify(report));
  kvMemBust(WARRANTY_NUM_FLAG);
  warrantyNumMem = report;
  return report;
}
function warrantyLeft(rec) {
  if (!rec.at) return null;
  const at = new Date(rec.at);
  const end = new Date(at.getTime());
  end.setFullYear(end.getFullYear() + 5);
  const ms = Math.max(0, end.getTime() - Date.now());
  const months = Math.floor(ms / (30.44 * 864e5));
  return { y: Math.floor(months / 12), m: months % 12, pct: Math.max(0, Math.min(100, Math.round(ms / (5 * 365.25 * 864e5) * 100))) };
}
function warrantyPdfData(rec) {
  const chips = String(rec.pieces == null ? '' : rec.pieces).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
  return certPdfData(rec, warrantyNum(rec), '', chips, warrantyLeft(rec));
}

/* لينك الشهادة: توقيع على السجل وصلاحيته أسبوع. اللينك بيتخدم من غير جلسة،
   عشان الموبايل ينزّل الملف على طول - والتوقيع هو اللي بيمنع أي حد يخمّن سجل
   حد تاني. */
async function certToken(env, id, expMs) {
  const exp = expMs || (Date.now() + 7 * 864e5);
  const secret = String(env.SESSION_SECRET || 'inshield-cert');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret + '|' + id + '|' + exp));
  const hex = Array.from(new Uint8Array(buf)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  return String(exp) + '.' + hex;
}
async function certTokenOk(env, id, token) {
  const t = String(token || '');
  const dot = t.indexOf('.');
  if (dot < 1) return false;
  const exp = Number(t.slice(0, dot));
  if (!exp || exp < Date.now()) return false;
  const want = await certToken(env, id, exp);
  if (want.length !== t.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ t.charCodeAt(i);
  return diff === 0;
}

/* الشهادة كملف PDF من السيرفر: لينك عادي، الموبايل بينزّله على طول. الصورة
   اللي جواه هي اللي المتصفح رَسمها (هو اللي بيشكّل العربي صح)، والسيرفر بيلفّها
   في صفحة A4. مفيش خط ولا تشكيل هنا، فمفيش حرف بيطلع مربع. */
/* لينكات التواصل في صفحة الجراج وصفحة الضمان كانت href="#" ومفيش حاجة بتحطها:
   الصفحتين بيتخدموا من غير app.js اللي بيعمله في باقي الموقع. السكربت ده بيعمل
   نفس الحاجة من نفس الإعدادات، فمفيش نسخة تانية من الأرقام. */
const CONTACT_LINKS_JS = "(function(){var c=(window.INSHIELD_CONFIG||{}).contact||{};" +
  "if(!c.whatsapp&&!c.phoneIntl)return;" +
  "var m={wa:c.whatsapp?('https://wa.me/'+c.whatsapp):'',tel:c.phoneIntl?('tel:'+c.phoneIntl):'',fb:c.facebook||'',maps:c.mapsUrl||''};" +
  "[].forEach.call(document.querySelectorAll('[data-wa],[data-tel],[data-fb],[data-maps]'),function(a){" +
  "var k=a.hasAttribute('data-wa')?'wa':a.hasAttribute('data-tel')?'tel':a.hasAttribute('data-fb')?'fb':'maps';" +
  "if(!m[k])return;a.setAttribute('href',m[k]);" +
  "if(k==='wa'||k==='fb'||k==='maps')a.setAttribute('target','_blank');a.setAttribute('rel','noopener');});" +
  "[].forEach.call(document.querySelectorAll('[data-phone]'),function(e){if(c.phoneDisplay)e.textContent=c.phoneDisplay;});" +
  "})();";

/* الرسم التقيل (مكتبة الـPDF + الخطوط + تشكيل العربي) بقى في عامل تاني
   (inshield-certs)، عشان كود الموقع ما يتحمّلش ٤٫٥ م.ب مع كل تشغيل. الموقع
   بيبعت السجل جاهز والعامل بيرجّع الملف؛ نفس الكود ونفس الخطوط، فالملف هو هو.
   لو العامل مش مربوط أو وقع، بنرمي خطأ عشان الخطة البديلة (صورة الشهادة
   المخزّنة) تشتغل زي الأول. */
async function certWorker(env, path, init) {
  if (!env.CERTS) throw new Error("certs-not-bound");
  const r = await env.CERTS.fetch("https://certs" + path, init);
  if (!r.ok) {
    /* رسالة العامل نفسه بتشرح السبب (اسم الملف الناقص أو الاستثناء)، فبناخدها
       بدل ما نرمي رقم الحالة وبس. */
    let body = '';
    try { body = (await r.text()).slice(0, 220); } catch (e) { body = ''; }
    throw new Error("certs " + r.status + " " + body);
  }
  return r;
}

async function renderCertViaWorker(env, rec, num) {
  const r = await certWorker(env, "/render", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ rec: rec, num: num })
  });
  return new Uint8Array(await r.arrayBuffer());
}

async function certPdfResponse(env, url, request) {
  const id = String(url.searchParams.get('id') || '');
  if (!(await certTokenOk(env, id, url.searchParams.get('t')))) return new Response('اللينك مش صالح', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const items = await warrantyList(env);
  const rec = items.filter(function (x) { return String(x.id) === id; })[0];
  const name = 'inshield-cert-' + (rec ? warrantyNum(rec) : id).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf';
  const headers = {
    'content-type': 'application/pdf',
    'content-disposition': 'attachment; filename="' + name + '"',
    'cache-control': 'private, max-age=60',
    'x-robots-tag': 'noindex, nofollow'
  };
  /* الملف بيتكتب نص على السيرفر: عربي متشكّل صح، وحجم صغير، وبيتفتح على أي جهاز.
     الرسم بيتكاش في حافة كلاودفلير (مش في KV)، فالشهادة اللي بتتشاف تاني
     مبتكلفش أي عملية تخزين. مفتاح الكاش فيه الرقم وتاريخ آخر تعديل. */
  if (rec) {
    const num = warrantyNum(rec);
    const seal = certSeal(rec, num);
    /* الملف بيتحفظ في التخزين أول ما الرسم ينجح مرة واحدة. عامل الشهادات
       بيسقط في التشغيل البارد لما الـCPU يعدّي الحد (المكتبة ٤٫٥ م.ب
       بتتحمّل مع أول طلب)، فكان التحميل بيرجع «الملف لسه بيتجهز» لكل
       الشهادات. بعد الحفظ، التحميل بقى قراية من التخزين - مفيش رسم خالص. */
    const pdfKey = certPdfKey(id, seal);
    if (env.CATALOGUE_KV) {
      try {
        const saved = await env.CATALOGUE_KV.get(pdfKey, 'arrayBuffer');
        if (saved && saved.byteLength > 1000) return new Response(saved, { status: 200, headers: headers });
      } catch (e) { /* التخزين ما ردّش: نكمّل بالرسم */ }
    }
    let cacheKey = null;
    try { cacheKey = new Request(url.origin + '/api/cert.pdf?id=' + encodeURIComponent(id) + '&v=' + encodeURIComponent(seal)); } catch (e) {}
    const edge = (typeof caches !== 'undefined' && caches && caches.default) ? caches.default : null;
    if (cacheKey && edge) { try { const hit = await edge.match(cacheKey); if (hit) return hit; } catch (e) {} }
    /* تلات محاولات: المحاولة اللي بتقع في تشغيل بارد اللي بعدها بتيجي على
       نسخة سخنة فبتنجح. */
    const pdf = await renderCertRetry(env, rec, num, 3);
    if (pdf) {
      const res = new Response(pdf, { status: 200, headers: headers });
      if (env.CATALOGUE_KV) { try { await env.CATALOGUE_KV.put(pdfKey, pdf.buffer); } catch (e) {} }
      if (cacheKey && edge) { try { await edge.put(cacheKey, res.clone()); } catch (e) {} }
      return res;
    }
  }
  let img = null;
  try { img = await env.CATALOGUE_KV.get('certimg:v1:' + id, 'arrayBuffer'); } catch (e) {}
  if (!img || !img.byteLength) return new Response('الملف مش جاهز دلوقتي. اضغط تاني بعد لحظة.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '2', 'cache-control': 'no-store' } });
  return new Response(buildPdfFromJpeg(new Uint8Array(img), 1240, 1754), { status: 200, headers: headers });
}

/* بصمة نسخة الشهادة: لو السجل اتعدّل، البصمة بتتغيّر والملف بيترسم من جديد. */
function certSeal(rec, num) {
  /* الرقم وتاريخ آخر تعديل والشهر. الشهر مش اليوم: الشهادة فيها «فاضل من
     الضمان كام»، فلازم تتجدد، بس مرة في الشهر كفاية - التجديد اليومي كان
     بيخلي الملف يترسم كل يوم من غير داعي، والرسم هو اللي كان بيسقط. */
  return [String(num == null ? '' : num), rec.updatedAt || rec.at || '', cairoToday().slice(0, 7)].join('|');
}
function shortHash(str) {
  let h = 0x811c9dc5;
  const t = String(str || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
  return h.toString(36);
}
function certPdfKey(id, seal) {
  return 'certpdf:v1:' + String(id || '') + ':' + shortHash(seal);
}
async function renderCertRetry(env, rec, num, tries) {
  const n = tries || 1;
  for (let attempt = 0; attempt < n; attempt++) {
    try {
      const out = await renderCertViaWorker(env, rec, num);
      if (out && out.byteLength > 1000) return out;
    } catch (e) {}
    if (attempt < n - 1) await new Promise(function (r) { setTimeout(r, 200); });
  }
  return null;
}
/* تسخين ملفات الشهادات في الخلفية وقت ما اللوحة تفتح سجل الضمان: العميل
   اللي بينزّل شهادته بعد كده بياخدها من التخزين على طول. */
async function warmCerts(env, items) {
  if (!env.CATALOGUE_KV) return;
  let done = 0;
  for (const x of (items || [])) {
    if (done >= 3) break;
    const id = String((x && x.id) || '');
    if (!id) continue;
    const num = warrantyNum(x);
    const key = certPdfKey(id, certSeal(x, num));
    let have = null;
    try { have = await env.CATALOGUE_KV.get(key); } catch (e) { continue; }
    if (have) continue;
    done++;
    const pdf = await renderCertRetry(env, x, num, 2);
    if (pdf) { try { await env.CATALOGUE_KV.put(key, pdf.buffer); } catch (e) {} }
  }
}

/* شهادة نموذجية ببيانات مكتوبة، عشان نتأكد إن السيرفر بيرسم العربي صح
   على الحقيقي. مفيش فيها بيانات عميل ولا سجل حقيقي. */
async function certSampleResponse(env, request) {
  /* الشهادة النموذجية بتترسم في عامل الشهادات بنفس الكود القديم بالظبط،
     عشان مكتبة الـPDF ما ترجعش لكود الموقع. */
  const sample = await certWorker(env, "/sample", { method: "GET" });
  const pdf = await sample.arrayBuffer();
  return new Response(pdf, { status: 200, headers: {
    'content-type': 'application/pdf',
    'content-disposition': 'inline; filename="inshield-certificate-sample.pdf"',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow'
  } });
}

async function warrantyList(env) {
  const d = await kvJson(env, WARRANTY_KEY);
  return d && Array.isArray(d.items) ? d.items : [];
}

/* نسخة السجل في ريبو خاص على جيتهاب: ناقل تاني غير كلاودفلير، ومجاني.
   الريبو العام (الكتالوج) ممنوع فيه بيانات عملا. لو التوكن مش مسموح له
   بإنشاء ريبو أو الكتابة فيه، الدالة بترجع الخطأ والنسخة المحلية بتفضل شغّالة،
   واللوحة بتقول الحقيقة بدل ما تدّعي إن فيه نسخة. */
const WARRANTY_REPO_DEFAULT = 'inshield-warranty';

function warrantyCsv(items) {
  const q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
  const head = ['التاريخ', 'الاسم', 'التليفون', 'اللوحة', 'العربية', 'القطع'].map(q).join(',');
  const rows = items.map(function (x) {
    return [x.at, x.name, x.phone, x.plate, x.model, x.pieces].map(q).join(',');
  });
  return '\ufeff' + [head].concat(rows).join('\r\n') + '\r\n';
}

async function warrantyRepo(env) {
  const owner = String(env.GITHUB_OWNER || 'mahmoudsherif96');
  return owner + '/' + String(env.WARRANTY_REPO || WARRANTY_REPO_DEFAULT);
}

async function warrantyEnsureRepo(env, repo) {
  const r = await fetch('https://api.github.com/repos/' + repo, { headers: ghHeaders(env) });
  if (r.ok) return;
  if (r.status !== 404) throw new Error('github repo ' + r.status);
  const name = repo.split('/')[1];
  const made = await fetch('https://api.github.com/user/repos', {
    method: 'POST', headers: ghHeaders(env),
    body: JSON.stringify({ name: name, private: true, auto_init: true, description: 'InShield warranty register (private)' })
  });
  if (!made.ok) {
    const j = await made.json().catch(function () { return {}; });
    throw new Error('github create repo ' + made.status + ' ' + (j.message || ''));
  }
  await new Promise(function (res) { setTimeout(res, 1200); });
}

async function warrantyMirror(env, items) {
  if (!env.GITHUB_TOKEN) return { ok: false, error: 'توكن GitHub مش متظبط' };
  const repo = await warrantyRepo(env);
  const when = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const msg = 'warranty: ' + when + ' (' + items.length + ')';
  const files = [{ path: 'warranty.csv', content: warrantyCsv(items) }];
  /* الترتيب هنا هو الإصلاح: بنكتب الأول، وبنسأل عن إنشاء الريبو بس لو
     الكتابة قالت إن الريبو مش موجود (404). قبل كده كان بيسأل «الريبو موجود؟»
     وبعدين ينشئه - وجيت هب بيرجّع 404 للتوكن اللي مش شايف الريبو، فكل حفظ
     كان بيحاول ينشئ ريبو موجود بالفعل، وبيفشل بـ403، واللوايح بتقول للراجل
     إن النسخة الخارجية وقعت وهو ملهاش ذنب.
     لو الريبو موجود والتوكن مش مسموح له بيه، الكتابة نفسها هي اللي هتقول. */
  try {
    try {
      const commit = await commitFiles(env, msg, files, { repo: repo, branch: 'main', attempts: 2 });
      return { ok: true, repo: repo, commit: commit && commit.url };
    } catch (e) {
      const m = String((e && e.message) || e);
      if (!/ 404(\s|$)/.test(m)) throw e;
      await warrantyEnsureRepo(env, repo);
      const commit = await commitFiles(env, msg, files, { repo: repo, branch: 'main', attempts: 2 });
      return { ok: true, repo: repo, commit: commit && commit.url };
    }
  } catch (e) {
    const m = String((e && e.message) || e);
    /* رسالة بتقول السبب الحقيقي، مش رسالة إنشاء ريبو مش مفهومة */
    let why = m;
    if (/create repo 403/.test(m)) why = 'التوكن مش مسموح له بإنشاء ريبو';
    else if (/ 404(\s|$)/.test(m)) why = 'الريبو الخاص ' + repo + ' مش ظاهر للتوكن (محتاج صلاحية عليه)';
    else if (/ 401(\s|$)| 403(\s|$)/.test(m)) why = 'التوكن مش مسموح له بالكتابة في ' + repo;
    return { ok: false, repo: repo, error: why };
  }
}

function warrantyClean(raw) {
  const s = function (v, n) { return String(v == null ? '' : v).trim().slice(0, n); };
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    name: s(src.name, 80),
    phone: s(src.phone, 30),
    plate: s(src.plate, 20),
    model: s(src.model, 80),
    year: s(src.year, 4),
    vin: s(src.vin, 40),
    kit: s(src.kit, 120),
    pieces: s(src.pieces, 300),
    installer: s(src.installer, 80),
    /* السعر اللي اتباع بيه: رقم صحيح بالجنيه، وبيتحفظ مع السجل للبانل والشيت
       بس — الشهادة اللي بتطلع للعميل ما بتقراهوش. صفر = مش متسجل. */
    price: (function () { const n = Number(String(src.price == null ? '' : src.price).replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? Math.round(n) : 0; })()
  };
}
const BACKUP_BRANCH = 'backup';

async function ensureBranch(env, repo, branch) {
  const r = await fetch('https://api.github.com/repos/' + repo + '/git/ref/heads/' + branch, { headers: ghHeaders(env) });
  if (r.ok) return;
  if (r.status !== 404) throw new Error('github ref ' + r.status);
  const mainRef = await fetch('https://api.github.com/repos/' + repo + '/git/ref/heads/main', { headers: ghHeaders(env) });
  if (!mainRef.ok) throw new Error('github main ref ' + mainRef.status);
  const main = await mainRef.json();
  const made = await fetch('https://api.github.com/repos/' + repo + '/git/refs', {
    method: 'POST', headers: ghHeaders(env),
    body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: main.object.sha })
  });
  if (!made.ok) throw new Error('github create branch ' + made.status + ' ' + (await made.text()).slice(0, 120));
}

async function runKvBackup(env) {
  const repo = GH_REPO;
  const status = { at: new Date().toISOString(), keys: {}, images: 0, ok: false, error: null };
  const files = [];
  try {
    for (const k of BACKUP_KEYS) {
      const v = await env.CATALOGUE_KV.get(k);
      if (v === null) { status.keys[k] = 'absent'; continue; }
      files.push({ path: 'backups/' + k.replace(/[/:]/g, '_') + '.json', content: v });
      status.keys[k] = v.length;
    }
    /* الصور: بنقرا القيمة بس للصور الجديدة. الفهرس بيتحفظ في التخزين، وكل
       نسخة بتقرا اللي اتضاف من النسخة اللي قبلها — مش الـ٣٨٠٠ صورة كل ٦ ساعات. */
    let known = null;
    try {
      const rawIdx = await env.CATALOGUE_KV.get('backup:img-index');
      known = rawIdx ? JSON.parse(rawIdx) : null;
    } catch (e) { known = null; }
    const knownSet = new Set(Array.isArray(known) ? known : []);
    const firstRun = !Array.isArray(known);
    const seen = [];
    let cursor = null;
    do {
      const page = await env.CATALOGUE_KV.list({ prefix: 'img:', limit: 1000, cursor: cursor || undefined });
      for (const key of page.keys) {
        seen.push(key.name);
        if (knownSet.has(key.name)) continue;
        const buf = await env.CATALOGUE_KV.get(key.name, 'arrayBuffer');
        if (!buf) continue;
        files.push({ path: 'backups/img/' + key.name.slice(4), content: new Uint8Array(buf) });
        status.images++;
      }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    status.newImages = status.images;
    status.totalImages = seen.length;
    /* الفهرس بيتكتب بعد نجاح الكوميت (تحت) عشان لو الكوميت فشل ما نعلّمش
       صور إنها اتنسخت وهي ما اتنسختش. */
    status.indexFirstRun = firstRun;
    status.ok = true;
    files.push({ path: 'backups/_status.json', content: JSON.stringify(status, null, 2) + '\n' });
    await ensureBranch(env, repo, BACKUP_BRANCH);
    const commit = await commitFiles(env, 'backup: ' + status.at, files, { branch: BACKUP_BRANCH });
    status.commit = commit && commit.sha;
    /* الفهرس بيتحدّث بعد الكوميت الناجح بس. */
    try { await env.CATALOGUE_KV.put('backup:img-index', JSON.stringify(seen)); } catch (e) {}
  } catch (e) {
    /* فشل النسخة لازم يبان: بنكتب الحالة في التخزين حتى لو الكوميت نفسه فشل.
       العلامة اللي حد بيشوفها: آخر كوميت على فرع backup — لو وقف، النسخة وقفت. */
    status.error = String((e && e.message) || e);
    files.push({ path: 'backups/_status.json', content: JSON.stringify(status, null, 2) + '\n' });
    try { await commitFiles(env, 'backup FAILED: ' + status.at, files, { branch: BACKUP_BRANCH }); } catch (e2) {}
  }
  try { await env.CATALOGUE_KV.put('backup:last', JSON.stringify(status)); } catch (e) {}
  return status;
}

/* ---- زينة رأس السنة ٢٠٢٧ (موسمية) — نسخة فخمة ----
   ذهبي وأبيض شفاف بس: خطوط رفيعة، نجوم صغيرة، رنّات ثلج، نقط ضوء. مفيش أي لون
   تاني ومفيش أشكال كرتونية. فتحات (slots) منفصلة على كل الصفحات:
   #ny27-band (شريط علوي) · #ny27-c1/#ny27-c2 (كورنرات) · .ny27-year (٢٠٢٧)
   · #ny27-rail-l/#ny27-rail-r (جناب) · فواصل بين الأقسام · زينة الفوتر.
   كل حاجة pointer-events:none، والجناب جوه بادينج الصفحة فمش فوق أي محتوى،
   ومفيش سكرول أفقي، والحركة بتقف لو الجهاز طالب تقليلها. */

const NY_GOLD = '#e6c76a', NY_CREAM = '#f6efd8';

/* نجمة رفيعة رباعية (sparkle) بخطوط مش مليانة */
function nySpark(x, y, r, cls) {
  return '<g class="' + (cls || '') + '" transform="translate(' + x + ',' + y + ')" stroke="' + NY_GOLD + '" stroke-width="1.5" fill="none" stroke-linecap="round">'
    + '<line x1="0" y1="' + (-r) + '" x2="0" y2="' + r + '"/><line x1="' + (-r) + '" y1="0" x2="' + r + '" y2="0"/>'
    + '<line x1="' + (-r * 0.45).toFixed(1) + '" y1="' + (-r * 0.45).toFixed(1) + '" x2="' + (r * 0.45).toFixed(1) + '" y2="' + (r * 0.45).toFixed(1) + '"/>'
    + '<line x1="' + (-r * 0.45).toFixed(1) + '" y1="' + (r * 0.45).toFixed(1) + '" x2="' + (r * 0.45).toFixed(1) + '" y2="' + (-r * 0.45).toFixed(1) + '"/>'
    + '</g>';
}
/* رنّة ثلج رفيعة */
function nyFlake(x, y, r) {
  let out = '<g transform="translate(' + x + ',' + y + ')" stroke="' + NY_CREAM + '" stroke-width="1.2" fill="none" opacity="0.85" stroke-linecap="round">';
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i, c = Math.cos(a), si = Math.sin(a);
    out += '<line x1="0" y1="0" x2="' + (c * r).toFixed(1) + '" y2="' + (si * r).toFixed(1) + '"/>'
      + '<line x1="' + (c * r * 0.62).toFixed(1) + '" y1="' + (si * r * 0.62).toFixed(1) + '" x2="' + (c * r * 0.86 - si * r * 0.26).toFixed(1) + '" y2="' + (si * r * 0.86 + c * r * 0.26).toFixed(1) + '"/>'
      + '<line x1="' + (c * r * 0.62).toFixed(1) + '" y1="' + (si * r * 0.62).toFixed(1) + '" x2="' + (c * r * 0.86 + si * r * 0.26).toFixed(1) + '" y2="' + (si * r * 0.86 - c * r * 0.26).toFixed(1) + '"/>';
  }
  return out + '</g>';
}
/* نقطة ضوء (bokeh) */
function nyBokeh(x, y, r, o) {
  return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + NY_CREAM + '" opacity="' + o + '" class="ny27-bk"/>';
}

/* الشريط العلوي: خط ذهبي رفيع متقوّس، معلّق منه نجوم ورنّات ثلج صغيرة + نقط ضوء. */
function nyBunting() {
  const W = 1440, H = 120, N = 9, TOP = 22, CTRL = 62;
  const xs = [];
  for (let i = 0; i <= N; i++) xs.push((i * W) / N);
  let rope = 'M0,' + TOP;
  for (let i = 1; i <= N; i++) {
    const mx = ((xs[i - 1] + xs[i]) / 2).toFixed(1);
    rope += ' Q' + mx + ',' + CTRL + ' ' + xs[i].toFixed(1) + ',' + TOP;
  }
  let items = '';
  for (let i = 0; i < N; i++) {
    const mx = (xs[i] + xs[i + 1]) / 2;
    const len = 14 + (i % 3) * 9;
    items += '<line x1="' + mx.toFixed(1) + '" y1="' + (TOP + (CTRL - TOP) * 0.5).toFixed(1) + '" x2="' + mx.toFixed(1) + '" y2="' + (TOP + (CTRL - TOP) * 0.5 + len).toFixed(1) + '" stroke="' + NY_GOLD + '" stroke-width="1" opacity="0.6"/>';
    const cy = TOP + (CTRL - TOP) * 0.5 + len + 9;
    items += (i % 2 === 0) ? nySpark(mx, cy, 6 + (i % 3) * 1.6, 'ny27-tw') : nyFlake(mx, cy, 6 + (i % 3) * 1.4);
  }
  let bokeh = '';
  [[120, 34, 2.2, .5], [430, 66, 1.6, .4], [700, 30, 2.6, .55], [980, 70, 1.8, .4], [1290, 38, 2.2, .5]].forEach(function (a) {
    bokeh += nyBokeh(a[0], a[1], a[2], a[3]);
  });
  return '<svg class="ny27-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="' + rope + '" stroke="' + NY_GOLD + '" stroke-width="1.5" fill="none" opacity="0.85" stroke-linecap="round"/>'
    + items + bokeh + '</svg>';
}

/* كورنر فخم: خط ذهبي مزدوج رفيع + نجمة صغيرة. */
function nyCorner() {
  return '<svg viewBox="0 0 150 150" aria-hidden="true">'
    + '<path d="M6,6 L64,6 M6,6 L6,64" stroke="' + NY_GOLD + '" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.9"/>'
    + '<path d="M18,18 L48,18 M18,18 L18,48" stroke="' + NY_GOLD + '" stroke-width="1" fill="none" stroke-linecap="round" opacity="0.55"/>'
    + nySpark(72, 72, 9, 'ny27-tw') + nyFlake(52, 96, 6) + nyBokeh(100, 46, 1.8, .55)
    + '</svg>';
}

/* الجناب: خط ذهبي رأسي رفيع جدًا + نجمة أو رنّة ثلج كل مسافة. */
function nyRailSvg() {
  let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 420" width="40" height="420">'
    + '<line x1="20" y1="0" x2="20" y2="420" stroke="' + NY_GOLD + '" stroke-width="1" opacity="0.35"/>';
  for (let i = 0; i < 4; i++) {
    const y = 60 + i * 105;
    out += (i % 2 === 0) ? nySpark(20, y, 7, 'ny27-tw') : nyFlake(20, y, 6.5);
  }
  return out + nyBokeh(27, 190, 1.6, .45) + nyBokeh(13, 300, 1.4, .4) + '</svg>';
}

const NY_RAIL_URI = 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(nyRailSvg());
const NY_DIV_URI = 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 26" width="460" height="26">'
  + '<path d="M4,10 Q60,24 116,10 Q172,24 228,10 Q284,24 340,10 Q396,24 452,10" stroke="' + NY_GOLD + '" stroke-width="1.3" fill="none" opacity="0.7"/>'
  + nySpark(230, 12, 7, '') + nyBokeh(120, 16, 1.6, .5) + nyBokeh(340, 16, 1.6, .5) + '</svg>');
const NY_FOOT_URI = 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 30" width="600" height="30" preserveAspectRatio="none">'
  + '<path d="M0,8 Q75,24 150,8 Q225,24 300,8 Q375,24 450,8 Q525,24 600,8" stroke="' + NY_GOLD + '" stroke-width="1.4" fill="none" opacity="0.7"/>'
  + nySpark(150, 14, 6, '') + nySpark(450, 14, 6, '') + nyBokeh(300, 18, 1.8, .5) + '</svg>');

/* الزينة الموسمية اتشالت (محمود رفضها). سايبين بس تنسيق شبكة سابقة الأعمال
   اللي كان متحطوط في نفس البلوك، عشان /work ما يتكسرش. */
const SEASON_CSS = '<style id="ny27-css">'
  + '.work-grid .work-tile{aspect-ratio:9/16;background:#0b0f0b;overflow:hidden}'
  + '.work-grid .work-tile video.wt-video,.work-grid .work-tile img{width:100%;height:100%;object-fit:cover;display:block}'
  + '</style>';
const SEASON_MARK = '';

/* الشكل الثابت (placeholder) لازم يطابق الكارت الحقيقي، وإلا المستخدم بيشوف
   الشكل القديم لحظة قبل ما app.js يبني الجديد — نفس ملاحظة محمود على الريفريش. */
const PH_MARKUP = '<div class="ins-search" aria-hidden="true">' +
  '<svg class="ins-search-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0-2a8 8 0 1 0 4.9 14.3l4.4 4.4 1.4-1.4-4.4-4.4A8 8 0 0 0 10 2Z"/></svg>' +
  '<input class="ins-search-inp" type="text" placeholder="دور على ماركة أو موديل…" readonly tabindex="-1">' +
  '</div>' +
  '<div class="sel-row" aria-hidden="true">' +
  '<label class="sel-f"><span class="sel-lbl">الماركة</span><input class="sel-inp" type="text" placeholder="اختار" readonly tabindex="-1"></label>' +
  '<label class="sel-f"><span class="sel-lbl">الموديل</span><input class="sel-inp" type="text" placeholder="اختار" readonly tabindex="-1"></label>' +
  '<label class="sel-f"><span class="sel-lbl">الفئة</span><input class="sel-inp" type="text" placeholder="اختار" readonly tabindex="-1"></label>' +
  '<label class="sel-f"><span class="sel-lbl">السنة</span><input class="sel-inp" type="text" placeholder="اختار" readonly tabindex="-1"></label>' +
  '<button class="btn btn-primary" id="selGo" type="button" disabled tabindex="-1">شوف الكيت</button>' +
  '</div>';

async function withSeason(request, res) {
  try {
    const u = new URL(request.url);
    if (/^\/(admin|api)\b/.test(u.pathname)) return res;
    if (res.headers.get('content-type', '').indexOf('text/html') < 0) return res;
    if (res.status === 204 || res.status === 206) return res;
    const html = await res.text();
    if (html.indexOf('id="ny27-frame"') > -1) return new Response(html, res);
    let out = html.replace('</head>', SEASON_CSS + '</head>');
    /* استبدال الشكل الثابت القديم بالشكل الحالي (بحث + ٤ خانات + زرار تحت). */
    out = out.replace(/<div class="sel-row" aria-hidden="true">[\s\S]*?<\/button>\s*<\/div>/, PH_MARKUP);
    /* الشريط بيتحط تحت الهيدر مباشرة لو الصفحة فيها هيدر، وإلا أول البودي. */
    const head = /<header[^>]*class="[^"]*site-head[^"]*"[^>]*>[\s\S]*?<\/header>/i.exec(out);
    if (head) {
      const at = head.index + head[0].length;
      out = out.slice(0, at) + SEASON_MARK + out.slice(at);
    } else {
      out = out.replace(/<body([^>]*)>/i, '<body$1>' + SEASON_MARK);
    }
    const h = new Headers(res.headers);
    h.delete('content-length');
    h.delete('content-encoding');
    return new Response(out, { status: res.status, headers: h });
  } catch (e) { return res; }
}

export default {
  /* كرون كلاودفلير: نسخة احتياطية من حالة البانل. مش بتلمس الموقع. */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runKvBackup(env));
    /* نسخة سجل الضمان في الريبو الخاص، كل ٦ ساعات، حتى لو محدش فتح اللوحة. */
    ctx.waitUntil((async function () {
      try {
        const items = await warrantyList(env);
        if (items.length) await warrantyMirror(env, items);
      } catch (e) { /* النسخة الجاية تحاول تاني */ }
    })());
  },
  async fetch(request, env, ctx) {
    KVGETS = 0;
    STORAGE_DOWN = false;
    KV_ERR = '';
    try {
      NO_CACHE = request.headers.get('x-fresh') === '1' || new URL(request.url).searchParams.get('fresh') === '1';
    } catch (e) { NO_CACHE = false; }
    /* الدومين الجديد هو العنوان الرسمي للموقع. أي طلب جاي على لينك workers.dev
       بيحوّل 301 على inshieldprotection.com بنفس المسار والاستعلام، عشان جوجل
       ما يشوفش نسختين من نفس الصفحة. الدومين الجديد ما بيتحوّلش على نفسه. */
    const reqUrl = new URL(request.url);
    if (reqUrl.hostname === 'inshield-catalogue.inshield-eg.workers.dev') {
      return Response.redirect('https://inshieldprotection.com' + reqUrl.pathname + reqUrl.search, 301);
    }
    /* كاش الحافة لصفحات الموقع العربي. الهدف: الزيارة المتكررة تتنفّذ من غير
       أي قراءة من التخزين. الشروط اللي بيمشي عليها:
       - GET بس، ومن غير توكن معاينة (pv) — المعاينة عمرها ما بتتخزن.
       - العربي بس. الإنجليزي بيتخدم private/no-store زي ما هو (تحت).
       - المسار صفحة (من غير امتداد)، ومش /admin ولا /api.
       - المفتاح فيه اللغة + رقم الإصدار (site:rev) + المسار، فمستحيل نسخة
         عربي تخدم طلب إنجليزي أو العكس، وأي حفظ من اللوحة بيبطّله فورًا. */
    const pageCacheKey = (function () {
      try {
        if (request.method !== 'GET') return null;
        /* أي لينك معاينة لازم يعدّي الكاش: الكاش مفتاحه المسار بس، فطلب
           ?txpv= كان بياخد نسخة الزوار المنشورة — يعني معاينة النصوص
           ومعاينة الصفحات كانوا بيرجعوا بالمنشور وانت فاكرهم شغالين. */
        const sp = reqUrl.searchParams;
        if (sp.get('pv') || sp.get('txpv') || sp.get('pgpv') || sp.get('edit') === '1' || sp.get('fresh') === '1') return null;
        const pth = reqUrl.pathname;
        if (/^\/(admin|api)(\/|$)/.test(pth)) return null;
        if (/\.(png|jpe?g|webp|gif|svg|ico|css|js|mjs|json|xml|txt|pdf|woff2?|ttf|mp4|webm)$/i.test(pth)) return null;
        if (wantsEn(request)) return null;
        return pth;
      } catch (e) { return null; }
    })();
    /* مفتاح الصفحة المولّدة: نفس شروط كاش الحافة بس من غير استثناء الإنجليزي،
       لأن النسخة الإنجليزية بتتولّد وقت النشر ولازم تتخدم من الأصول كمان. */
    const preKey = (function () {
      try {
        if (request.method !== 'GET') return null;
        if (reqUrl.searchParams.get('pv')) return null;
        const pth = reqUrl.pathname;
        if (/^\/(admin|api)(\/|$)/.test(pth)) return null;
        if (/\.(png|jpe?g|webp|gif|svg|ico|css|js|mjs|json|xml|txt|pdf|woff2?|ttf|mp4|webm)$/i.test(pth)) return null;
        return pth;
      } catch (e) { return null; }
    })();
    /* بصمة النشر: كاش الحافة بيعيش ١٠ دقايق، ورقم إصدار الموقع بيتغيّر مع
       النشر من البانل مش مع ديبلوي كود. من غير البصمة دي، أي ديبلوي بيغيّر
       HTML أو ملفات JS/CSS كان بيتخدم من الكاش القديم لحد ما وقته يخلص،
       والزائر يشوف النسخة القديمة بعد النشر. بتتزوّد مع كل ديبلوي بيلمس
       صفحات أو أصول. */
    const PAGE_BUILD = '2027-01-03p';
    let edgePageCache = null;
    if (pageCacheKey) {
      try { edgePageCache = caches.default; } catch (e) { edgePageCache = null; }
      if (edgePageCache) {
        try {
          const rev = await siteRev(env);
          const ck = new Request(reqUrl.origin + pageCacheKey + '?lang=' + (wantsEn(request) ? 'en' : 'ar') + '&rev=' + encodeURIComponent(rev) + '&b=' + PAGE_BUILD, { method: 'GET' });
          const hit = await edgePageCache.match(ck);
          if (hit) {
            /* ترويسات التشخيص على رد الكاش: صفر قراءة، والرد جه من الحافة. */
            const hh = new Headers(hit.headers);
            hh.set('x-edge-cache', 'hit');
            hh.set('x-kv-gets', '0');
            return new Response(hit.body, { status: hit.status, headers: hh });
          }
        } catch (e) {}
      }
    }
    /* معاينة: لو الطلب جاي بلينك معاينة، التخزين بيرجّع المسودة للطلب ده بس */
    /* صفحة مولّدة وقت النشر: بتتخدم من الأصول بدل ما تترندر في الوركر. الوركر
       بيفضل هو اللي بيجاوب كل مسار صفحة (الملفات مش بتتلمس هنا)، فالمعاينة
       ?pv= بتروح للرندر زي ما هي. لو الملف مش موجود (صفحة جديدة لسه ما اتولّدتش)
       بنكمّل عادي على الرندر. */
    if (preKey && request.method === 'GET' && !reqUrl.searchParams.get('pv')) {
      try {
        const pk = preKey === '/' ? 'home' : preKey.replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9._-]+/g, '__');
        /* نسختين وقت النشر: عربي و(إنجليزي بلاحقة @en). الزائر بياخد نسخة
           لغته من أول بايت بدل ما الجافاسكريبت يترجم بعد التحميل. */
        /* الصفحات المولّدة في مجلد ثابت، وجوّه علامة برقم إصدار المحتوى اللي
           اتبنت بيه. كده تصفير الرقم في التخزين مش بيحرق كل الصفحات (زي ما حصل)،
           وأول حفظ من البانل بيفشّل العلامة فالصفحة تترندر من جديد. */
        const variant = pk + (wantsEn(request) ? '-en' : '') + '.html';
        let pre = await env.ASSETS.fetch(new Request(reqUrl.origin + '/_pages/live/' + variant, { method: 'GET' }));
        /* رقم المحتوى بيتقرا بس لو الصفحة المولّدة موجودة فعلاً: مسار مش موجود
           (زي طلبات البوتات) ما بيكلفش ولا قراية من التخزين. */
        const cre = (pre && pre.status === 200) ? await contentRev(env) : '1';
        /* ممنوع الاحتياطي للعربي هنا: الزائر الإنجليزي كان بياخد الملف العربي
           لما نسخة -en تكون لسه ما اتولّدتش، فالصفحة تفتح عربي في الوضع
           الإنجليزي. مفيش نسخة إنجليزي = رندر حيّ باللغة الصح. */
        if (pre && pre.status === 200) {
          const body = await pre.text();
          /* الرقم 1 هو قيمة الاحتياطي لما مفتاح المحتوى مش موجود، مش حفظ من
             البانل. فلو التخزين رجّع 1 بنخدم الصفحة المولّدة زي ما هي، وأي رقم
             حقيقي (حفظ من البانل) لازم يطابق العلامة بالظبط. */
          if (cre !== '1' && body.indexOf('name="x-content-rev" content="' + cre + '"') < 0) { pre = null; }
          if (pre) { return servePre(body, pre); }
        }
      } catch (e) { /* مفيش صفحة مولّدة: الرندر هو الطريق */ }
    }
    let pvToken = '';
    try {
      pvToken = new URL(request.url).searchParams.get('pv') || '';
      /* صفحات كتير بترسم من ملفات JSON بتتجاب بعد تحميل الصفحة (سابقة الأعمال،
         الماركات، الأكثر مبيعاً، التقييمات). الطلبات دي مش شايلة توكن المعاينة،
         فبنلاقيه في الـreferer — نفس الأصل، فالمتصفح بيبعته كامل. من غير كده
         المعاينة كانت بتورّي المنشور في الأجزاء دي وانت فاكرها شغالة. */
      if (!pvToken) {
        const ref = request.headers.get('referer') || '';
        if (ref) { try { pvToken = new URL(ref).searchParams.get('pv') || ''; } catch (e2) { pvToken = ''; } }
      }
    } catch (e) { pvToken = ''; }
    const effEnv = pvToken ? await previewEnv(env, pvToken) : env;
    /* كاش الـisolate بيتفتح للمعاينة: من غيره، طلب زائر قبله بيدّي الصفحة
       المنشورة، وقراية المسودة بتتخزن في الكاش فتطلع للزوار بعد كده.
       بنفضّي الكاش قبل الطلب وبعده، والطلب ده لوحده اللي بيشوف المسودة. */
    if (pvToken) kvMemBust();
    const siteRes = await withTexts(effEnv, request, withSeason(request, withSecurityHeaders(await handleRequest(request, effEnv, ctx))));
    /* بيانات الموقع آخر طبقة: الأرقام والروابط بتتستبدل في الـHTML النهائي،
       فبتغطي الصفحات الثابتة والـSSR وأي صفحة جديدة من غير ما تلمسها. */
    const outRes = await withSiteData(effEnv, request, siteRes);
    if (pvToken) {
      kvMemBust();
      /* رد المعاينة ما بيتخزنش على كلاودفلير ولا على المتصفح: الرد ده فيه مسودة،
         ولو اتخزن ممكن يوصل لزائر عادي. */
      try {
        const h = new Headers(outRes.headers);
        h.set('cache-control', 'no-store, no-cache, must-revalidate');
        h.set('x-robots-tag', 'noindex, nofollow');
        return new Response(outRes.body, { status: outRes.status, headers: h });
      } catch (e) { return outRes; }
    }
    /* اللغة: الصفحة بترسم عربي أو إنجليزي حسب كوكي الزائر، والكاش المشترك على
       الـedge كان بيخلط النسختين (زائر إنجليزي بياخد نسخة عربي مخزنة، فالصفحة
       ترجع lang=ar ونصها مخلوط). النسخة الإنجليزية بقت على المتصفح بس، فكل
       زائر بياخد لغته، والعربي بيفضل متخزن على الـedge زي ما هو. */
    try {
      if (wantsEn(request) && /text\/html/i.test(outRes.headers.get('content-type') || '')) {
        const h = new Headers(outRes.headers);
        h.set('cache-control', 'private, max-age=0, no-store');
        /* الزائر الإنجليزي: الصفحة نفسها بتتعلّم إنجليزي في السيرفر (lang/dir
           وكلام القشرة)، مش بس العنوان. جوجل وقارئ الشاشة بيقروا السمة دي،
           فلو فضلت ar/rtl الصفحة بتتقرا غلط. نفس اللي /warranty بيعمله. */
        let body = null;
        try { body = await outRes.text(); } catch (e) { body = null; }
        if (body == null) return new Response(outRes.body, { status: outRes.status, headers: h });
        let en = shellLang(body, true);
        /* الرئيسية: عنوانها ووصفها في الملف عربي، فبيتبدلوا هنا للزائر الإنجليزي. */
        /* عناوين الصفحات دي متولّدة عربي في الكود، وبتفضل عربي في التاب
           عند الزائر الإنجليزي. الخريطة دي بس للعناوين. */
        const EN_TITLES = {
          '/about': 'About us | InShield Protection',
          '/privacy': 'Privacy policy | InShield',
          '/terms': 'Terms & conditions | InShield',
          '/work': 'Our work | InShield',
          '/garage': 'Your garage | InShield',
          '/warranty': 'Warranty check | InShield',
          '/guides/screens': 'Screen and gauge protection | InShield',
          '/guides/gauges-console': 'Gauges, console and piano black protection | InShield',
          '/guides/tpu-film': 'TPU film: what it is and what it does | InShield',
          '/guides/interior-protection': 'Interior protection kit: what it covers | InShield',
          '/guides/which-kit-fits': 'Which kit fits your car? | InShield',
          '/guides/pre-cut-vs-hand-cut-ppf': 'Plotter-cut or hand-cut? | InShield',
          '/guides/warranty-system': 'Car film warranty in Egypt | InShield',
          '/search': 'Search protection pieces | InShield',
          '/book': 'Book a fitting | InShield'
        };
        const enTitle = EN_TITLES[reqUrl.pathname.replace(/\/+$/, '') || '/'];
        if (enTitle) {
          en = en.replace(/<title>[^<]*<\/title>/, '<title>' + enTitle + '</title>');
          en = en.replace(/<meta property="og:title" content="[^"]*"/, '<meta property="og:title" content="' + enTitle + '"');
          en = en.replace(/<meta name="twitter:title" content="[^"]*"/, '<meta name="twitter:title" content="' + enTitle + '"');
        }
        if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
          en = en.replace(/<title>[^<]*<\/title>/, '<title>InShield | Car interior protection in TPU film</title>');
          en = en.replace(/<meta name="description" content="[^"]*"/, '<meta name="description" content="Interior protection for your car in pre-cut TPU film: screen, gauges and piano black, with a 5-year warranty. Pick your model and year and see the kit."');
          en = en.replace(/<meta property="og:title" content="[^"]*"/, '<meta property="og:title" content="InShield | Car interior protection in TPU film"');
          en = en.replace(/<meta property="og:description" content="[^"]*"/, '<meta property="og:description" content="Interior protection for your car in pre-cut TPU film: screen, gauges and piano black, with a 5-year warranty."');
        }
        h.delete('content-length');
        return new Response(en, { status: outRes.status, headers: h });
      }
    } catch (e) { /* لو الترويسات مش قابلة للتعديل نكمّل بالرد زي ما هو */ }
    try {
      /* عدّاد القراءات: لطلب التشخيص (?kvstats=1) وللفحص الدوري اللي بيبعت
         x-monitor، عشان تقرير الفحص يقول كلف كام قراءة بدل التخمين. */
      if (new URL(request.url).searchParams.get('kvstats') === '1' || request.headers.get('x-monitor')) {
        const h = new Headers(outRes.headers);
        h.set('x-kv-gets', String(KVGETS));
        h.set('cache-control', 'no-store');
        return new Response(outRes.body, { status: outRes.status, headers: h });
      }
    } catch (e) {}
    /* تخزين الصفحة العربية بعد ما اتبنت: ١٠ دقايق على الحافة، والمفتاح فيه
       رقم الإصدار اللي بيتغيّر مع أي حفظ من اللوحة. */
    if (pageCacheKey && edgePageCache) {
      try {
        if (outRes.status === 200 && /text\/html/i.test(outRes.headers.get('content-type') || '') && !wantsEn(request)) {
          const rev = await siteRev(env);
          const ck = new Request(reqUrl.origin + pageCacheKey + '?lang=' + (wantsEn(request) ? 'en' : 'ar') + '&rev=' + encodeURIComponent(rev) + '&b=' + PAGE_BUILD, { method: 'GET' });
          const h = new Headers(outRes.headers);
          /* الكاش الداخلي هو اللي بيخدم الزوار؛ الرد نفسه بيطلع no-store
             عشان كاش كلاودفلير الخارجي ما يمسكش نسخة قديمة بعد النشر. */
          h.set('cache-control', 'private, no-store');
          h.set('x-edge-cache', 'miss');
          /* النسخة اللي بتتخزن لازم تكون قابلة للتخزين: كاش الحافة بيرفض
             يخزّن رد مكتوب عليه no-store أو private، وكانت دي السبب إن كل
             طلب كان بيرجع miss ويدفع ١٥ قراية من التخزين. الرد اللي بيروح
             للمتصفح بيفضل no-store زي ما هو. */
          const sh = new Headers(outRes.headers);
          sh.delete('set-cookie');
          sh.set('cache-control', 'public, max-age=0, s-maxage=600');
          sh.set('x-edge-cache', 'hit');
          const stored = new Response(outRes.body, { status: outRes.status, headers: sh });
          const copy = new Response(stored.clone().body, { status: outRes.status, headers: h });
          ctx.waitUntil(edgePageCache.put(ck, stored).catch(function () {}));
          return copy;
        }
      } catch (e) {}
    }
    return outRes;
  }
};
