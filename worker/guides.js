/* صفحات الأدلة والصفحات التعريفية: نص مكتوب بإيد، مش متولد من الداتا، عشان كده
   مش بيتحط في الكتالوج. كل صفحة بتحيل لصفحات الكتالوج الحقيقية، ودي اللي بتشيل
   التفاصيل اللي بتتغير. البودي HTML جاهز، وبيتحط جوه #view-app في نفس الـshell،
   فالفوتر والهيدر واللينكات شغالين زي أي صفحة تانية. */

export const GUIDE_PATHS = ['/guides/interior-protection', '/guides/screens', '/guides/gauges-console', '/guides/tpu-film', '/guides/which-kit-fits', '/guides/pre-cut-vs-hand-cut-ppf', '/guides/warranty-system', '/about', '/privacy', '/terms'];

export const GUIDES = {
  'guides/interior-protection': {
    title: 'حماية شاشات وعدادات وبيانو بلاك — إيه اللي بيحميه الكيت | إن شيلد',
    desc: 'حماية عدادات وسكرينات حماية وكونسول، وحماية البيانو بلاك (Pianoblack): إيه اللي بيغطيه الكيت بفيلم TPU شفاف، وإيه اللي مش بيعمله، وبيركب إزاي.',
    titleEn: 'What the kit protects in your car | InShield',
    descEn: 'The film protects the screens, the cluster and the piano black from everyday scratches. What it does, what it does not do, and how it fits.',
    body: `<article class="guide">
<h1 data-i18n="guide.protect.h1">إيه اللي الكيت بيحميه في عربيتك؟</h1>
<p data-i18n="guide.protect.p1">أول حاجة بتتخربش في العربية مش بابها. الشاشة. وبعدها العدّاد. وبعدهم الكونسول اللامع اللي بينوّر من أول يوم.</p>
<p data-i18n="guide.protect.p2">والخدوش دي مش بتيجي من حاجة كبيرة. بتيجي من منديل ورق بتشيل بيه التراب، ومن خاتم، ومن مفتاح اترمى على الكونسول، ومن شمس القاهرة اللي قاعدة على العدادات طول النهار.</p>
<h2 data-i18n="guide.protect.h2parts">الأجزاء اللي بنحميها</h2>
<p><span data-i18n="guide.protect.p3a">الكيت مش قطعة واحدة. الكيت قطع مقصوصة، كل واحدة على جزء. الفيلم بيركب على الشاشات والعدادات والبيانو بلاك، وباقي القطع بتختلف من موديل لموديل — صفحة موديلك في</span> <a href="/brands" data-i18n="guide.protect.p3link">الكتالوج</a> <span data-i18n="guide.protect.p3b">بتقولك القطع اللي بتتركب على عربيتك بالظبط.</span></p>
<h2 data-i18n="guide.protect.h2film">الفيلم إيه بالظبط</h2>
<p><span data-i18n="guide.protect.p4a">TPU شفاف، بمعالجة ذاتية للخدوش السطحية: الخدش الخفيف بيرجع يختفي مع الوقت والحرارة. ومقصوص على الموديل والسنة، مش متر بيتقص عندك بالسكين. تفاصيل</span> <a href="/material" data-i18n="guide.protect.p4link">الفيلم هنا</a><span data-i18n="guide.protect.p4b">.</span></p>
<h2 data-i18n="guide.protect.h2not">واللي هو مش بيعمله</h2>
<ul>
<li data-i18n="guide.protect.li1">مش حماية خارجية للدهان. ده شغل تاني خالص.</li>
<li data-i18n="guide.protect.li2">مش سكرينة موبايل. الفيلم ده على أجزاء الكابينة، وسمكه وتركيبه مختلفين.</li>
<li data-i18n="guide.protect.li3">مش بيغيّر شكل الصالون: شفاف، من غير لمعة زيادة ومن غير حواف باينة.</li>
</ul>
<h2 data-i18n="guide.protect.h2fit">بيركب إزاي</h2>
<p data-i18n="guide.protect.p5">بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك في القاهرة والجيزة، أو في الفرع، وبنشحن لكل محافظات مصر، والضمان 5 سنين.</p>
<h2 data-i18n="guide.protect.h2next">الخطوة اللي بعدها</h2>
<p><span data-i18n="guide.protect.p6a">اختار ماركة عربيتك من</span> <a href="/brands" data-i18n="foot.catalogue">الكتالوج</a> <span data-i18n="guide.protect.p6b">وشوف القطع اللي بتتركب على موديلك بالظبط. ولو موديلك مش موجود، ابعتلنا على واتساب وإحنا نقولك.</span></p>
<div class="guide-photos"><img src="/assets/img/rows/row-2.jpg" alt="كونسول وسطى بلمعة بيانو بلاك، الجزء اللي بيغطيه كيت إن شيلد" loading="lazy"><img src="/assets/img/rows/row-3.jpg" alt="مفاتيح نوافذ وبيانو بلاك في باب العربية" loading="lazy"></div>

<p class="guide-cta"><a class="btn btn-primary" href="/models" data-i18n="guide.protect.cta">شوف كيت عربيتك</a> <a class="btn btn-wa" href="https://wa.me/201147020100" rel="noopener" target="_blank">واتساب</a></p>

<h2 data-i18n="guide.protect.faqH2">أسئلة شائعة</h2>
<p data-i18n-html="guide.protect.faq1"><strong>الكيت بيغطي إيه بالظبط؟</strong> الشاشات والعدادات والبيانو بلاك، وباقي القطع بتختلف من موديل لموديل.</p>
<p data-i18n-html="guide.protect.faq2"><strong>الضمان؟</strong> الضمان خمس سنين، وبيغطي عيب في التركيب أو عيب في الخامة. والقطع التالفة بتتغير، واللي بتدفعه رسوم التركيب.</p>
<p data-i18n-html="guide.protect.faq3"><strong>السعر كام؟</strong> مفيش أسعار على الموقع: اختار الكيت اللي محتاجه، وابعتلنا، ونرد عليك بالسعر على واتساب.</p>

<p class="guide-links"><span data-i18n="guide.protect.parts">صفحات الأجزاء:</span> <a href="/guides/screens" data-i18n="guide.protect.partScreen">الشاشة</a> · <a href="/guides/gauges-console" data-i18n="guide.protect.partGauges">العدادات والكونسول والبيانو بلاك</a> · <a href="/guides/tpu-film" data-i18n="guide.protect.partFilm">فيلم TPU</a></p>

<p class="guide-links"><span data-i18n="see.also">شوف كمان:</span> <a href="/brands/bmw/x3-2026-2027">BMW X3 2026-2027</a> · <a href="/brands/byd/yuan-up-2024">BYD Yuan Up 2024</a> · <a href="/electric" data-i18n="guide.linkElectric">العربيات الكهربائية</a> · <a href="/work" data-i18n="guide.linkWork">شغلنا</a></p>
<h2 class="guide-en-h">In English</h2>
<p dir="ltr" class="guide-en">Interior protection film is a clear TPU layer cut to fit the surfaces you touch every day: the display, the instrument cluster and the gloss black console and trim. Each kit is pre-cut for a specific model and year, so it arrives ready to install, with a five-year warranty and delivery across Egypt. Pick your car in the catalogue to see the exact pieces for your model, or message us on WhatsApp.</p>
</article>`
  },
  'guides/which-kit-fits': {
    title: 'إزاي تعرف الكيت اللي على مقاس عربيتك؟ | إن شيلد',
    desc: 'الماركة والموديل والسنة والفئة: إيه اللي بيحدد كيت الانتريور، وإيه اللي تبعته على واتساب لو مش متأكد.',
    titleEn: 'How to find the kit that fits your car | InShield',
    descEn: 'Make, model, year and trim: what decides the kit, and what to send us on WhatsApp if you are not sure.',
    body: `<article class="guide">
<h1 data-i18n="guide.fit.h1">إزاي تعرف الكيت اللي على مقاس عربيتك؟</h1>
<p data-i18n="guide.fit.p1">أربع حاجات بتحدد الكيت: الماركة، والموديل، والسنة، والفئة. تلاتة منهم سهلة، والرابعة هي اللي بتوقف الناس عندنا على واتساب.</p>
<h2 data-i18n="guide.fit.h2make">الماركة والموديل</h2>
<p data-i18n="guide.fit.p2">كل ماركة ليها كيتات لوحدها، وكل موديل ليه قطعه. BMW X3 مش زي BMW 4 Series، ولا الشاشة ولا الكونسول. عشان كده الكتالوج ماشي بالماركة الأول، وبعدين الموديل.</p>
<h2 data-i18n="guide.fit.h2year">السنة</h2>
<p data-i18n="guide.fit.p3">نفس الموديل بيتغيّر من سنة لسنة، وأحياناً التغيير في الشاشة نفسها أو في الكونسول. عشان كده كل كيت في الكتالوج مكتوب عليه سنينه، زي 2026-2027، ومش بنعمم.</p>
<h2 data-i18n="guide.fit.h2trim">الفئة</h2>
<p data-i18n="guide.fit.p4">الفئة هي نسخة العربية. BMW X3 عندنا فيها 20 - xLine و30 xDrive. الفئات ممكن تختلف في الشاشة أو الكونسول، عشان كده بنكتب الفئات على صفحة الموديل. لو فئتك مش مكتوبة، مش معناها إن مفيش كيت، معناها إننا محتاجين نتأكد منك.</p>
<h2 data-i18n="guide.fit.h2minute">إزاي تتأكد في دقيقة</h2>
<ol>
<li><span data-i18n="guide.fit.li1a">افتح صفحة ماركتك من</span> <a href="/brands" data-i18n="foot.catalogue">الكتالوج</a>.</li>
<li data-i18n="guide.fit.li2">اختار الموديل والسنة.</li>
<li data-i18n="guide.fit.li3">بص على قطع الكيت اللي ظاهرة، وقارنها باللي في عربيتك.</li>
<li data-i18n="guide.fit.li4">لو الشاشة أو الكونسول مختلفين، ابعتلنا صورة قبل ما تطلب.</li>
</ol>
<h2 data-i18n="guide.fit.h2missing">لو موديلك مش موجود</h2>
<p data-i18n="guide.fit.p5">الكتالوج فيه 679 موديل لـ85 ماركة، من 2013 لـ2027، ولسه بيكبر. لو عربيتك مش موجودة، فيه حلين: تسألنا ونقولك لو الكيت متاح، أو «تفصيل كيت» لو محتاج مقاس مخصوص.</p>
<h2 data-i18n="guide.fit.h2send">إيه اللي تبعته على واتساب</h2>
<p data-i18n="guide.fit.p6">صورة للصالون من قدام، وصورة للشاشة وهي شغالة، واسم الفئة من الرخصة أو من كتالوج العربية. بالصورتين دول بنعرف الكيت من غير ما تتحرك.</p>
<p class="guide-links"><span data-i18n="see.also">شوف كمان:</span> <a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/years/2026" data-i18n="guide.link2026">موديلات 2026</a> · <a href="/brands/bmw/x3-2026-2027">BMW X3 2026-2027</a> · <a href="/brands/byd/yuan-up-2024">BYD Yuan Up 2024</a></p>
<h2 class="guide-en-h">In English</h2>
<p dir="ltr" class="guide-en">Every kit is cut for one model, one year and one trim. Start from the brand page, pick your model and year, and the page shows the exact pieces included. If your trim is not listed, or the screen in your car looks different, send a photo of the interior on WhatsApp and we will confirm the right kit before you order.</p>
</article>`
  },
  'guides/screens': {
    title: 'حماية شاشات العربية | إن شيلد',
    desc: 'إيه اللي بيحميه كيت إن شيلد على شاشة عربيتك، والخدوش بتيجي منين، وإيه اللي مش بيحميه. كيت مقصوص على مقاس موديلك.',
    body: `<article class="guide">
<h1>حماية شاشات العربية — الشاشة والسكرين</h1>
<p>حماية مش بتبان. ولمعان بيفضل. الشاشة أول حاجة بتتخربش في العربية، والكيت بيغطيها بفيلم شفاف مقصوص على مقاس موديلك.</p>

<h2>إيه اللي الكيت بيحميه على الشاشة</h2>
<p>مع إن شيلد يمكنك الحفاظ على شاشات اللمس والأسطح الداخلية لتبدو وكأنها جديدة وخالية من الخدوش ولا عيوب.</p>
<p>والكيت مش قطعة واحدة. الكيت قطع مقصوصة، كل واحدة على جزء. الفيلم بيركب على الشاشات والعدادات والبيانو بلاك، وباقي القطع بتختلف من موديل لموديل — صفحة موديلك في <a href="/brands">الكتالوج</a> بتقولك القطع اللي بتتركب على عربيتك بالظبط.</p>

<div class="guide-photos"><img src="/assets/img/rows/row-1.jpg" alt="شاشة وعدادات عربية، الأجزاء اللي بيغطيها كيت إن شيلد" loading="lazy"><img src="/assets/img/interiors/bmw-x3-2026-2027.jpg" alt="صالون عربية بي إم دبليو X3 بعد تركيب حماية إن شيلد" loading="lazy"></div>

<h2>الخدوش بتيجي منين؟</h2>
<p>والخدوش دي مش بتيجي من حاجة كبيرة. بتيجي من منديل ورق بتشيل بيه التراب، ومن خاتم، ومن مفتاح اترمى على الكونسول، ومن شمس القاهرة اللي قاعدة على العدادات طول النهار.</p>

<h2>الفيلم إيه بالظبط</h2>
<p>فيلم TPU شفاف بيتلزق على الشاشات والعدادات والبيانو بلاك، بيحميها من الخدوش والدوائر اللي بتيجي مع الوقت. مقصوص على مقاس عربيتك بالظبط.</p>
<p>TPU شفاف، بمعالجة ذاتية للخدوش السطحية: الخدش الخفيف بيرجع يختفي مع الوقت والحرارة. ومقصوص على الموديل والسنة، مش متر بيتقص عندك بالسكين.</p>
<p>مميزات الفيلم كاملة في <a href="/guides/tpu-film">صفحة فيلم TPU</a>.</p>

<h2>إيه اللي مش بيعمله</h2>
<ul>
<li>مش حماية خارجية للدهان. ده شغل تاني خالص.</li>
<li>مش سكرينة موبايل. الفيلم ده على أجزاء الكابينة، وسمكه وتركيبه مختلفين.</li>
<li>مش بيغيّر شكل الصالون: شفاف، من غير لمعة زيادة ومن غير حواف باينة.</li>
</ul>

<p class="guide-cta"><a class="btn btn-primary" href="/models">شوف كيت عربيتك</a> <a class="btn btn-wa" href="https://wa.me/201147020100" rel="noopener" target="_blank">واتساب</a></p>

<h2>التركيب والضمان</h2>
<p>بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك في القاهرة والجيزة، أو في الفرع، وبنشحن لكل محافظات مصر، والضمان خمس سنين.</p>

<h2>أسئلة شائعة</h2>
<p><strong>الكيت بيغطي الشاشة بس؟</strong> لا. الكيت بيغطي الشاشات والعدادات والبيانو بلاك، وباقي القطع بتختلف من موديل لموديل.</p>
<p><strong>السعر كام؟</strong> مفيش أسعار على الموقع: اختار الكيت اللي محتاجه، وابعتلنا، ونرد عليك بالسعر على واتساب.</p>
<p><strong>موديل عربيتي مش موجود في الكتالوج؟</strong> بنشتغل على كل ماركة، وكل موديل ليه كيته المتقص. لو موديلك مش موجود، ابعتلنا على واتساب وإحنا نقولك.</p>

<p class="guide-links">شوف كمان: <a href="/guides/screens">الشاشة</a> · <a href="/guides/gauges-console">العدادات والكونسول والبيانو بلاك</a> · <a href="/guides/tpu-film">فيلم TPU</a> · <a href="/guides/interior-protection">إيه اللي الكيت بيحميه</a></p>
</article>`
  },
  'guides/gauges-console': {
    title: 'حماية العدادات والكونسول والبيانو بلاك | إن شيلد',
    desc: 'العدادات والكونسول الوسطى والبيانو بلاك: إيه اللي بيغطيه كيت إن شيلد عليهم، وإيه اللي مش بيحميه.',
    body: `<article class="guide">
<h1>حماية العدادات والكونسول والبيانو بلاك</h1>
<p>بعد الشاشة، العدادات والكونسول الوسطى. دي الحتت اللي بتتلمس كل يوم، وفيها البيانو بلاك اللامع اللي بيبان فيه أي خدش.</p>

<h2>العدادات</h2>
<p>شمس القاهرة اللي قاعدة على العدادات طول النهار، والتراب اللي بيقعد على السطح، وأول مسحة بمنديل ورق — دي كلها بتسيب خدوش بتتراكم مع الوقت.</p>

<h2>الكونسول الوسطى</h2>
<p>بنعمل بروتكشن إن شيلد على حماية الكونسول وتحديد المناطق الأكثر احتكاكاً في سيارتك زي البيانو بلاك اللامع في الكونسول الوسطى لسيارتك.</p>

<h2>البيانو بلاك</h2>
<p>البيانو بلاك هو السطح اللامع اللي بيبان فيه كل خدش وبصمة، وبيجي في الكونسول الوسطى وفي أجزاء من الأبواب. الكيت بيغطيه بفيلم شفاف، من غير لمعة زيادة ومن غير حواف باينة.</p>

<div class="guide-photos"><img src="/assets/img/rows/row-2.jpg" alt="كونسول وسطى بلمعة بيانو بلاك، الجزء اللي بيغطيه كيت إن شيلد" loading="lazy"><img src="/assets/img/interiors/bmw-x3-2026-2027.jpg" alt="صالون عربية بي إم دبليو X3 بعد تركيب حماية إن شيلد" loading="lazy"></div>

<h2>الأبواب</h2>
<p>إن شيلد بتحمي أدوات التحكم الصغيرة في الأبواب زي مفاتيح النوافذ ومفاتيح تبديل المراية والبيانو بلاك اللي موجود في الأبواب.</p>

<h2>الفيلم</h2>
<p>TPU شفاف بمعالجة ذاتية للخدوش السطحية، مقصوص على الموديل والسنة، مش متر بيتقص عندك بالسكين. مميزاته كاملة في <a href="/guides/tpu-film">صفحة فيلم TPU</a>.</p>

<h2>إيه اللي مش بيعمله</h2>
<p>مش حماية للدهان من برّه، ومش بيغيّر شكل الكونسول: شفاف، من غير لمعة زيادة ومن غير حواف باينة.</p>

<p class="guide-cta"><a class="btn btn-primary" href="/models">شوف كيت عربيتك</a> <a class="btn btn-wa" href="https://wa.me/201147020100" rel="noopener" target="_blank">واتساب</a></p>

<h2>التركيب والضمان</h2>
<p>بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك في القاهرة والجيزة، أو في الفرع، وبنشحن لكل محافظات مصر، والضمان خمس سنين.</p>

<h2>أسئلة شائعة</h2>
<p><strong>إيه اللي الكيت بيغطيه في الكونسول؟</strong> المناطق الأكثر احتكاكاً في سيارتك، زي البيانو بلاك اللامع في الكونسول الوسطى وفي الأبواب.</p>
<p><strong>العدادات هتتغطى كلها؟</strong> القطع بتختلف من موديل لموديل. صفحة موديلك في <a href="/brands">الكتالوج</a> بتقولك القطع اللي بتتركب على عربيتك بالظبط.</p>
<p><strong>البيانو بلاك في الأبواب كمان؟</strong> أيوه، إن شيلد بتحمي البيانو بلاك اللي موجود في الأبواب، ومعاه مفاتيح النوافذ ومفاتيح تبديل المراية.</p>

<p class="guide-links">شوف كمان: <a href="/guides/screens">الشاشة</a> · <a href="/guides/gauges-console">العدادات والكونسول والبيانو بلاك</a> · <a href="/guides/tpu-film">فيلم TPU</a> · <a href="/guides/interior-protection">إيه اللي الكيت بيحميه</a></p>
</article>`
  },
  'guides/tpu-film': {
    title: 'فيلم TPU — إيه هو وإيه اللي بيعمله | إن شيلد',
    desc: 'فيلم TPU شفاف بيتلزق على الشاشات والعدادات والبيانو بلاك، مقصوص على مقاس عربيتك بالظبط. المميزات كاملة وإيه اللي مش بيعمله.',
    body: `<article class="guide">
<h1>فيلم TPU — اللي بيركب على الشاشات والعدادات والبيانو بلاك</h1>
<p>حماية مش بتبان. ولمعان بيفضل. وكل اللي بنتكلم عنه في الموقع ده فيلم واحد.</p>

<h2>إيه هو</h2>
<p>فيلم TPU شفاف بيتلزق على الشاشات والعدادات والبيانو بلاك، بيحميها من الخدوش والدوائر اللي بتيجي مع الوقت. مقصوص على مقاس عربيتك بالظبط.</p>

<h2>المميزات</h2>
<ul>
<li>أحسن استجابة للمس</li>
<li>سهل التنظيف</li>
<li>معالجة ذاتية ضد الخدوش</li>
<li>عالي الشفافية</li>
<li>قابل للإزالة</li>
<li>مقاوم للاصفرار</li>
<li>بدون فقاعات</li>
<li>مقاوم للأشعة فوق البنفسجية</li>
</ul>

<h2>مقصوص على المقاس</h2>
<p>الماركة والموديل والسنة والفئة: إيه اللي بيحدد الكيت. عشان كده بنشتغل على كل ماركة، وكل موديل ليه كيته المتقص، مش متر بيتقص عندك بالسكين.</p>

<div class="guide-photos"><img src="/assets/img/rows/row-3.jpg" alt="مفاتيح نوافذ وبيانو بلاك في باب العربية" loading="lazy"><img src="/assets/img/interiors/bmw-x3-2026-2027.jpg" alt="صالون عربية بي إم دبليو X3 بعد تركيب حماية إن شيلد" loading="lazy"></div>

<h2>إيه اللي مش بيعمله</h2>
<p>مش حماية خارجية للدهان، ومش سكرينة موبايل. الفيلم ده على أجزاء الكابينة، وسمكه وتركيبه مختلفين.</p>

<p class="guide-cta"><a class="btn btn-primary" href="/models">شوف كيت عربيتك</a> <a class="btn btn-wa" href="https://wa.me/201147020100" rel="noopener" target="_blank">واتساب</a></p>

<h2>التركيب والضمان</h2>
<p>بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك في القاهرة والجيزة، أو في الفرع، وبنشحن لكل محافظات مصر.</p>
<p>الضمان خمس سنين، وبيغطي عيب في التركيب أو عيب في الخامة. والقطع التالفة بتتغير، واللي بتدفعه رسوم التركيب.</p>

<h2>أسئلة شائعة</h2>
<p><strong>ينفع أشيله بعدين؟</strong> أيوه، الفيلم قابل للإزالة.</p>
<p><strong>بيصفرّ مع الوقت؟</strong> الفيلم مقاوم للاصفرار وللأشعة فوق البنفسجية.</p>
<p><strong>بيغيّر شكل الصالون؟</strong> لا. الفيلم شفاف، من غير لمعة زيادة ومن غير حواف باينة.</p>
<p><strong>السعر كام؟</strong> مفيش أسعار على الموقع: اختار الكيت اللي محتاجه، وابعتلنا، ونرد عليك بالسعر على واتساب.</p>

<p class="guide-links">شوف كمان: <a href="/guides/screens">الشاشة</a> · <a href="/guides/gauges-console">العدادات والكونسول والبيانو بلاك</a> · <a href="/guides/tpu-film">فيلم TPU</a> · <a href="/guides/interior-protection">إيه اللي الكيت بيحميه</a></p>
</article>`
  },
  about: {
    title: 'من نحن — إن شيلد InShield Protection',
    desc: 'إن شيلد (أن شيلد) بتعمل فيلم حماية داخلي للعربيات، مقصوص على مقاس الموديل بالظبط: الشاشة والعدادات والبيانو بلاك.',
    titleEn: 'About us | InShield',
    descEn: 'InShield makes interior protection film for cars, cut to fit the exact model: the screen, the instrument cluster and the piano black.',
    body: `<article class="guide">
<h1 data-i18n="about.h1">إحنا مين</h1>
<p data-i18n="about.p1">إن شيلد بتعمل حاجة واحدة: فيلم حماية داخلي للعربيات، مقصوص على مقاس الموديل بالظبط.</p>
<p data-i18n="about.p2">بنحمي الأجزاء اللي بتتخربش الأول — الشاشة، والعدادات، والبيانو بلاك — من غير ما نغيّر شكل الصالون.</p>
<p data-i18n="about.p3">بنشتغل على كل ماركة. الكتالوج فيه 679 موديل لـ85 ماركة، من 2013 لـ2027، وبيزيد كل شوية.</p>
<p data-i18n="about.p4">الفيلم TPU شفاف بمعالجة ذاتية للخدوش السطحية، وضمانه 5 سنين.</p>
<p data-i18n="about.p5">الكيت بيوصلك مقصوص وجاهز يتركب. بنركب قدام بيتك في القاهرة والجيزة، أو في الفرع، وبنشحن لكل محافظات مصر.</p>
<p data-i18n="about.p6">مفيش أسعار على الموقع: اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.</p>
<p data-i18n="about.p7">تليفون: 01147020100 — وكل لينكات التواصل في آخر الصفحة.</p>
<p><span data-i18n="see.also">شوف كمان:</span> <a href="/guides/interior-protection" data-i18n="guide.protection">إيه اللي الكيت بيحميه</a> · <a href="/guides/which-kit-fits" data-i18n="guide.whichKit">إزاي تعرف كيت عربيتك</a> · <a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>
</article>`
  },
  privacy: {
    title: 'سياسة الخصوصية — إن شيلد',
    desc: 'إيه اللي الموقع بيعرفه عنك وإيه اللي بيعدّه: مفيش حساب، مفيش كوكيز للزائر، وتحليلات مجمّعة بس.',
    titleEn: 'Privacy policy | InShield',
    descEn: 'What the site knows about you and what it counts: no account, no cookies for visitors, aggregate analytics only.',
    body: `<article class="guide">
<h1 data-i18n="privacy.h1">سياسة الخصوصية</h1>
<p data-i18n="privacy.p1">إحنا مش بنطلب منك تسجّل ولا تعمل حساب عشان تشوف الموقع. بتفتح، بتشوف، وبتمشي.</p>
<h2 data-i18n="privacy.h2count">إيه اللي بنعدّه</h2>
<p data-i18n="privacy.p2">بنعدّ فتح الصفحات: الماركة، والموديل، واليوم. مفيش اسم، ومفيش رقم تليفون، ومفيش إيميل، ومش بنحتفظ بعنوان IP.</p>
<h2 data-i18n="privacy.h2cookies">الكوكيز</h2>
<p data-i18n="privacy.p3">الموقع مش بيحط كوكيز للزائر. الكوكي الوحيد في الموقع بتاع دخول لوحة الإدارة، ومش بيوصلك.</p>
<h2 data-i18n="privacy.h2device">اللي بيتخزن على جهازك</h2>
<p data-i18n="privacy.p4">تفضيلين وبس: اللغة، وشكل العرض (قائمة أو شبكة). دول على جهازك إنت، وبيتشالوا لو مسحت بيانات المتصفح.</p>
<h2 data-i18n="privacy.h2host">الاستضافة والتحليلات</h2>
<p data-i18n="privacy.p5">الموقع مستضاف على Cloudflare وبيستخدم Cloudflare Web Analytics. زي أي استضافة، Cloudflare بتشوف الطلبات اللي بتوصل للموقع عشان توصّله. التحليلات دي مش بتعمل بروفايل ليك ولا بتتبعك في مواقع تانية، ومفيش إعلانات ولا بيكسلات تتبع على الموقع.</p>
<h2 data-i18n="privacy.h2wa">واتساب</h2>
<p data-i18n="privacy.p6">لما تكلمنا على واتساب، الكلام ده على واتساب، وسياسة الخصوصية بتاعتهم هي اللي بتنطبق عليه.</p>
<h2 data-i18n="privacy.h2booking">لما تحجز أو نركّب كيت</h2>
<p data-i18n="privacy.p7">لما تحجز أو نركّب كيت — بنكتب اسمك، ورقم تليفونك، ورقم العربية، والقطع اللي اتركبت. وبنحتفظ بيهم عندنا للضمان.</p>
<h2 data-i18n="privacy.h2question">لو عندك سؤال</h2>
<p data-i18n="privacy.p8">كلمنا على واتساب، وإحنا نجاوبك.</p>
</article>`
  },
  terms: {
    title: 'الشروط والأحكام — إن شيلد',
    desc: 'شروط التعامل مع إن شيلد: الضمان خمس سنين، والشحن لكل محافظات مصر، والأسعار بتتأكد على واتساب.',
    titleEn: 'Terms & conditions | InShield',
    descEn: 'The terms for dealing with InShield: a five-year warranty, shipping to every governorate in Egypt, and prices confirmed on WhatsApp.',
    body: `<article class="guide">
<h1 data-i18n="terms.h1">الشروط والأحكام</h1>
<p data-i18n="terms.p1">دي شروط التعامل مع إن شيلد: الضمان، والشحن، والأسعار.</p>
<h2 data-i18n="terms.h2warranty">الضمان</h2>
<p data-i18n="terms.p2">الضمان خمس سنين، وبيغطي عيب في التركيب أو عيب في الخامة. والقطع التالفة بتتغير، واللي بتدفعه رسوم التركيب.</p>
<h2 data-i18n="terms.h2shipping">الشحن</h2>
<p data-i18n="terms.p3">بنشحن لكل محافظات مصر. بنشحن أول ما الطلب يتأكد، وميعاد الوصول بنأكده معاك على واتساب. ولو عايز تركيب: بنركب عندك في القاهرة والجيزة، أو بنركب في الفرع.</p>
<h2 data-i18n="terms.h2prices">الأسعار</h2>
<p data-i18n="terms.p4">مفيش أسعار على الموقع. اختار الكيت اللي محتاجه وابعتلنا على واتساب، وبنرد عليك بالسعر.</p>
<p data-i18n="terms.p5">لو عندك سؤال في أي بند من دول، كلمنا على واتساب قبل ما تطلب.</p>
</article>`
  },

  'guides/pre-cut-vs-hand-cut-ppf': {
    title: 'القص بالماكينة ولا القطر؟ حماية صالون عربيتك | إن شيلد',
    desc: 'الفرق بين قص فيلم الحماية بالماكينة والقص اليدوي بالقطر: ليه الماكينة بتحمي الشاشات والبيانو بلاك من الخدوش، وإزاي الكيت بيطلع على المقاس بالمللي.',
    titleEn: 'Machine cutting vs hand cutting PPF | InShield',
    descEn: 'Machine cutting vs hand cutting for interior protection kits, and why machine-cut kits keep screens and piano black safe.',
    datePublished: '2026-12-30',
    dateModified: '2026-12-30',
    crumbs: [
      { name: 'الرئيسية', path: '/' },
      { name: 'القص الإلكتروني مقابل القص اليدوي', path: '/guides/pre-cut-vs-hand-cut-ppf' }
    ],
    body: `<article class="guide">
<nav class="crumb"><a href="/" data-i18n="crumb.home">الرئيسية</a><span>›</span><span data-i18n="guide.cut.crumb">القص بالماكينة مقابل القص بالقطر</span></nav>
<h1 data-i18n="guide.cut.h1">القص الإلكتروني بالماكينة ولا القص اليدوي بالقطر: إيه الأأمن لصالون عربيتك؟</h1>
<p data-i18n="guide.cut.p1">لو لسه مستلم عربيتك الزيرو، فأكيد أول حاجة بتفكر فيها هي إزاي تحافظ على الصالون من جوه زي ما خرج من التوكيل؛ خصوصاً شاشة الترفيه والعدادات الديجيتال، وأجزاء البيانو بلاك (Piano Black) في الكونسول الوسطي اللي بتتخربش من أقل لمسة أو مسحة فوطة.</p>
<p data-i18n="guide.cut.p2">بس لما تيجي تدور على مركز يعملك أفلام حماية (PPF)، هتلاقي سوق الحماية في مصر مقسوم لطريقتين في الشغل: القص اليدوي التقليدي بالقطر، والقص الإلكتروني المسبق بالماكينة (Pre-Cut System). في المقال ده هنقولك الفرق الحقيقي بينهم، وليه طريقة القص بتفرق جداً في أمان عربيتك.</p>
<h2 data-i18n="guide.cut.h2hand">أولاً: إيه هو القص اليدوي بالقطر (Bulk Installation)؟</h2>
<p data-i18n="guide.cut.p3">دي الطريقة التقليدية اللي لسه شغالة في أغلب الورش؛ الفني بيجيب رول خامة كامل، ويفرده مباشرة فوق شاشة العربية أو الكونسول الوسطي، وبعدين يبدأ يرسم الحدود ويقص الزيادات بإيده باستخدام قطر أو شفرة حادة والفيلم راكب على أجزاء العربية.</p>
<h3 data-i18n="guide.cut.h3risk">إيه خطورة القص اليدوي جوه عربيتك؟</h3>
<ul class="guide-list">
<li data-i18n="guide.cut.b1">مخاطرة تجريح الفابريكة: مهما كانت إيد الصنايعي خفيفة، إنك تمشي بشفرة حادة فوق شاشة تاتش أو جزء بيانو بلاك لامع دي مجازفة كبيرة؛ أي هزة إيد بسيطة أو ضغطة زيادة بتعمل خدش دائم في القطعة الأصلية تحت الفيلم، ومبتكتشفوش غير لما تشيل الحماية.</li>
<li data-i18n="guide.cut.b2">الحواف مش بتطلع مسطرة: القص باليد مستحيل يطلع نفس انحناءات المصنع بالمللي، وغالباً بتلاقي تعريجات خفيفة في الأطراف بتبان مع الوقت وبتلم تراب.</li>
<li data-i18n="guide.cut.b3">وقت تركيب طويل: العربية بتقعد وقت أطول عشان التفصيل والقياس والتعديل جوه الصالون.</li>
</ul>
<div class="guide-photos" style="grid-template-columns:1fr"><img src="/assets/img/guides/manual-cut-edge.jpg" alt="شكل حرف القطعة بعد القص اليدوي بالقطر: الحد متعرّج وغير مستوي، وأثر خدش على السطح اللامع (صورة توضيحية)" loading="lazy"></div>
<h2 data-i18n="guide.cut.h2pre">ثانياً: إيه هو القص الإلكتروني بالماكينة (Precision Pre-Cut)؟</h2>
<p data-i18n="guide.cut.p4">ده النظام اللي بنشتغل بيه في InShield Protection بنسبة 100%. الفكرة هنا إن مفيش أي قطر أو شفرة بتقرب من عربيتك نهائياً؛ إحنا بنختار موديل وسنة صنع عربيتك من قاعدة بيانات هندسية متخصصة، وماكينة كتر بلوتر (Cutting Plotter) بتقص كل قطعة لوحدها بدقة متناهية بالمللي قبل ما نلمس العربية.</p>
<div class="guide-photos"><img src="/assets/img/guides/cutting-machine.jpg" alt="ماكينة بلوتر بتقص فيلم حماية داخلي على الخط المرسوم في ملف المقاس" loading="lazy"><img src="/assets/img/guides/pre-cut-piece-fitting.jpg" alt="قطعة فيلم مقصوصة على المقاس بتتحط على كونسول بيانو بلاك وقت التركيب، من غير قطر ولا سكينة على العربية" loading="lazy"></div>
<h2 data-i18n="guide.cut.h2why">ليه القص الإلكتروني من InShield هو الأأمن لعربيتك؟</h2>
<ul class="guide-list">
<li data-i18n="guide.cut.b4">صفر مخاطرة (Zero Blade Risk): الكيت بيوصلك مقصوص وجاهز على التركيب المباشر، يعني شاشاتك والبيانو بلاك والفيبر في أمان تام من أي شفرة.</li>
<li data-i18n="guide.cut.b5">فينش فابريكة 100%: الحواف بتطلع ناعمة ومستقيمة وموزونة بالماكينة على قد انحناءات كل زرار وشاشة في عربيتك بالظبط، لدرجة إنك مش هتحس إن فيه طبقة حماية راكبة أصلاً.</li>
<li data-i18n="guide.cut.b6">جودة ثابتة مبتتغيرش: النتيجة مش متوقفة على مزاج الفني أو تركيزه في اليوم ده؛ لأن المقاس طالع من الماكينة ثابت ومظبوط في كل مرة.</li>
<li><span data-i18n="guide.cut.b7a">تركيب سريع ونظيف: لأن القطع جاهزة، التركيب بيخلص في وقت قياسي وبمنتهى النظافة، سواء عندنا في الفرع (</span><a href="https://maps.app.goo.gl/VArQ5N6K9LjPkQBj7" target="_blank" rel="noopener" data-i18n="guide.cut.b7link">لوكيشن الفرع على الخريطة</a><span data-i18n="guide.cut.b7b">) أو من خلال خدمة التركيب لحد باب البيت.</span></li>
</ul>
<h2 data-i18n="guide.cut.h2table">مقارنة سريعة: تختار القص الإلكتروني ولا اليدوي؟</h2>
<table class="cmp">
<thead><tr><th data-i18n="guide.cut.th0">وجه المقارنة</th><th data-i18n="guide.cut.th1">القص الإلكتروني المسبق (InShield)</th><th data-i18n="guide.cut.th2">القص اليدوي بالقطر</th></tr></thead>
<tbody>
<tr><th data-i18n="guide.cut.r1">استخدام القطر على العربية</th><td data-i18n="guide.cut.r1a">ممنوع تماماً (صفر شفرات)</td><td data-i18n="guide.cut.r1b">بيستخدم مباشرة فوق الشاشة والكونسول</td></tr>
<tr><th data-i18n="guide.cut.r2">دقة المقاس والحواف</th><td data-i18n="guide.cut.r2a">مطابقة بالمللي لأبعاد المصنع</td><td data-i18n="guide.cut.r2b">بتعتمد على شطارة وإيد الفني</td></tr>
<tr><th data-i18n="guide.cut.r3">أمان البيانو بلاك والشاشات</th><td data-i18n="guide.cut.r3a">آمن بنسبة 100%</td><td data-i18n="guide.cut.r3b">معرض للخدش أو علامات القطر</td></tr>
<tr><th data-i18n="guide.cut.r4">وقت التركيب</th><td data-i18n="guide.cut.r4a">سريع ومباشر</td><td data-i18n="guide.cut.r4b">بياخد وقت طويل في التفصيل</td></tr>
<tr><th data-i18n="guide.cut.r5">شكل الفينش النهائي</th><td data-i18n="guide.cut.r5a">ثابت وموزون بالماكينة</td><td data-i18n="guide.cut.r5b">ممكن يفرق من قطعة للتانية</td></tr>
</tbody>
</table>
<p><span data-i18n="guide.cut.p13a">في إن شيلد الطريقة واحدة على كل كيت: فيلم TPU شفاف، مقصوص على ملف الموديل، ومقاوم للخدوش، وضمان خمس سنين. والتركيب: عندك في القاهرة والجيزة، أو في الفرع (</span><a href="https://maps.app.goo.gl/VArQ5N6K9LjPkQBj7" target="_blank" rel="noopener" data-i18n="guide.cut.p13link">لوكيشن الفرع على الخريطة</a><span data-i18n="guide.cut.p13b">), أو شحن لكل محافظات مصر.</span></p>
<p><span data-i18n="guide.cut.p8a">والكيتات دي كلها متقصّة على ملف الموديل بتاعها. من الكتالوج:</span> <a href="/brands/geely/coolray-2027" data-i18n="guide.cut.m1">كيت جيلي كول راي</a><span data-i18n="guide.cut.p8b">،</span> <a href="/brands/mercedes-benz/c-class-w206-2022-2026" data-i18n="guide.cut.m2">كيت مرسيدس-بنز C-Class W206</a><span data-i18n="guide.cut.p8c">،</span> <a href="/brands/volkswagen/tiguan-2024-2027" data-i18n="guide.cut.m3">كيت فولكس فاجن تيجوان</a><span data-i18n="guide.cut.p8d">،</span> <a href="/brands/byd/tang-ev-2022-2025" data-i18n="guide.cut.m4">كيت بي واي دي Tang EV</a><span data-i18n="guide.cut.p8e">،</span> <a href="/brands/geely/ex5-2024-2027" data-i18n="guide.cut.m5">كيت جيلي EX5</a><span data-i18n="guide.cut.p8f">،</span> <a href="/brands/geely/ex2-2024-2027" data-i18n="guide.cut.m6">كيت جيلي EX2</a><span data-i18n="guide.cut.p8g">،</span> <a href="/brands/forthing/t5-2022-2027" data-i18n="guide.cut.m7">كيت فورثينج فرايدي T5</a><span data-i18n="guide.cut.p8h">،</span> <a href="/brands/mercedes-benz/glc-class-2023-2027" data-i18n="guide.cut.m8">كيت مرسيدس-بنز GLC-Class</a><span data-i18n="guide.cut.p8i">،</span> <a href="/brands/byd/seal-ev-2025" data-i18n="guide.cut.m9">كيت بي واي دي Seal EV</a><span data-i18n="guide.cut.p8j">، و</span><a href="/brands/mg/zs-2022-2027" data-i18n="guide.cut.m10">كيت إم جي ZS</a><span data-i18n="guide.cut.p8k">. وتقدر توصل لباقي الكيتات من</span> <a href="/brands" data-i18n="guide.cut.brands">صفحة الماركات</a><span data-i18n="guide.cut.p8l">.</span></p>
<p class="guide-cta-line" data-i18n="guide.cut.ctaH">عربيتك تستاهل أفضل حماية مع InShield</p>
<p class="guide-cta"><a class="btn btn-primary" href="/models" data-i18n="guide.cut.cta1">اختار عربيتك</a> <a class="btn btn-wa" href="https://wa.me/201147020100" rel="noopener" target="_blank" data-i18n="guide.cut.cta2">كلمنا على واتساب</a></p>
<p class="guide-links"><span data-i18n="see.also">شوف كمان:</span> <a href="/guides/which-kit-fits" data-i18n="guide.cut.l1">إزاي تعرف كيت عربيتك</a> · <a href="/guides/tpu-film" data-i18n="guide.cut.l2">فيلم TPU</a> · <a href="/models" data-i18n="guide.cut.l3">كل الموديلات</a></p>
<h2 class="guide-en-h">In English</h2>
<p dir="ltr" class="guide-en">The first question from a new-car owner is usually not the price: will the kit be cut on the car? That worry comes from the old method, where film is sold by the metre and cut on the car: the technician draws the line on measured paper, then cuts along it with a blade beside the screen and the piano black. InShield kits are cut on a plotter from a measurement database worked out in millimetres for each model, trim and year, so the piece arrives already cut and no blade or cutting tool comes near the car during fitting. Machine-cut edges land on the edge of the part itself and repeat exactly from the same file; a hand-drawn line leaves small irregularities, sometimes inside the shape and sometimes outside, and that shows most on glossy piano black, around the screens and buttons. InShield kits are pre-cut in clear TPU film, scratch-resistant, with a five-year warranty, fitted at your door or shipped across Egypt.</p>
</article>`
  },
  'guides/warranty-system': {
    title: 'ضمان أفلام حماية السيارات في مصر | إن شيلد',
    desc: 'إزاي بيشتغل الضمان الإلكتروني في إن شيلد: خمس سنين على التركيب والخامة، استبدال في أول ٣٠ يوم، وإزاي تتأكد من ضمانك برقم الشهادة أو الموبايل أو النمرة.',
    titleEn: 'Car protection film warranty in Egypt | InShield',
    descEn: 'How the InShield electronic warranty works: five years on the fitting and the film, replacement in the first 30 days, and how to check your warranty by certificate number, phone or plate.',
    datePublished: '2026-12-30',
    dateModified: '2026-12-30',
    crumbs: [
      { name: 'الرئيسية', path: '/' },
      { name: 'دليل الضمان الإلكتروني', path: '/guides/warranty-system' }
    ],
    faq: [
      { q: 'الضمان كام سنة؟', a: 'خمس سنين من تاريخ التركيب المكتوب في سجل الضمان، ويوم الانتهاء نفسه داخل الضمان.' },
      { q: 'الضمان بيغطي إيه بالظبط؟', a: 'عيب في التركيب أو عيب في الخامة. القطعة بتتغيّر، واللي بتدفعه رسوم التركيب.' },
      { q: 'أنا مش لاقي سجلي في صفحة الضمان، أعمل إيه؟', a: 'جرّب نمرة العربية أو رقم الموبايل اللي الحجز اتعمل بيه أو رقم الضمان اللي في الشهادة. ولو لسه مش ظاهر، كلمنا على واتساب وإحنا ندوّر عليه.' },
      { q: 'إزاي أستلم شهادة الضمان؟', a: 'الشهادة بتطلع مع التركيب وفيها رقم ضمان، وتنزّلها PDF من صفحة الضمان بعد ما تتأكد من السجل.' },
      { q: 'الاستبدال في أول ٣٠ يوم؟', a: 'في أول ٣٠ يوم أي قطعة فيها مشكلة بتتستبدل. بعد كده الحالة بتتقيّم على شروط الضمان.' }
    ],
    body: '<article class="guide">\n<nav class="crumb"><a href="/">الرئيسية</a><span>›</span><span>دليل الضمان الإلكتروني</span></nav>\n<h1>الضمان الإلكتروني في إن شيلد: إيه اللي بيغطيه وإزاي تتأكد منه</h1>\n<p>أي حد بيركّب فيلم حماية بيسأل سؤال واحد قبل ما يدفع: «وبعد سنة؟». الفيلم ممكن يبان حلو يوم التركيب، والسؤال الحقيقي هو إيه اللي هيحصل لو حصلت مشكلة بعد شهور. عشان كده الضمان عندنا مش ورقة بتتنسى في الدرج: كل كيت ليه سجل إلكتروني وشهادة تقدر تتأكد منها في أي وقت.</p>\n<h2>يعني إيه ضمان إلكتروني؟</h2>\n<p>مع كل تركيب بنكتب سجل للعربية: الموديل والسنة، والقطع اللي اتركبت، وتاريخ التركيب. السجل ده هو اللي الضمان بيتبني عليه، ومنه بتطلع شهادة الضمان برقم خاص بيها. يعني الضمان مربوط بالعربية والقطع اللي اتركبت فعلاً، مش بكلام شفهي.</p>\n<h2>إيه اللي الضمان بيغطيه؟</h2>\n<ul class="guide-list"><li><strong>التركيب:</strong> أي عيب في تركيب القطع — فقاعة، حد مش ملزوق، أو قطعة اتحركت من مكانها.</li><li><strong>الخامة:</strong> أي عيب في الفيلم نفسه من جوه، زي عيب في التصنيع بيطلع لوحده من غير سبب منك.</li><li><strong>المدة:</strong> خمس سنين من تاريخ التركيب المكتوب في السجل، ويوم الانتهاء نفسه داخل الضمان.</li></ul>\n<h2>أول ٣٠ يوم، وبعد الـ٣٠ يوم</h2>\n<p>في أول ٣٠ يوم من التركيب، أي قطعة فيها مشكلة بتتستبدل. بعد الـ٣٠ يوم، الحالة بتتقيّم على شروط الضمان: لو المشكلة عيب في التركيب أو عيب في الخامة، القطعة بتتغير، واللي بتدفعه رسوم التركيب بس.</p>\n<h2>إزاي تتأكد من ضمانك؟</h2>\n<p>من صفحة الضمان على الموقع: تكتب نمرة العربية، أو رقم الموبايل اللي الحجز اتعمل بيه، أو رقم الضمان اللي في الشهادة، وتشوف سجلك: العربية، والقطع اللي اتركبت، وتاريخ التركيب، وفاضل كام من الخمس سنين.</p>\n<p>لو مالقيتش السجل، جرّب رقم تاني من التلاتة، ولو لسه مش ظاهر كلمنا على واتساب وإحنا ندوّر عليه معاك.</p>\n<h2>إزاي بتستلم شهادة الضمان؟</h2>\n<p>الشهادة بتطلع مع التركيب وفيها رقم ضمان خاص بعربيتك. بعد ما تتأكد من سجلك في صفحة الضمان، تنزّل الشهادة <strong>PDF</strong> من نفس الصفحة وتحتفظ بيها.</p>\n<div class="guide-photos" style="grid-template-columns:1fr"><img src="/assets/img/guides/warranty-certificate.png" alt="نموذج شهادة ضمان إن شيلد — نفس شكل الشهادة اللي بتوصلك، من غير بيانات" style="aspect-ratio:auto;background:#fff" loading="lazy"></div>\n<p>دي شكل شهادة الضمان اللي بتوصلك، والخانات بتتملى ببيانات العربية.</p>\n<h2>حاجات مهمة تعرفها</h2>\n<ul class="guide-list"><li>الضمان محسوب من تاريخ التركيب المكتوب في السجل، مش من تاريخ الشراء.</li><li>القطع التالفة بتتغيّر، واللي بتدفعه رسوم التركيب.</li><li>لو رقم موبايلك اتغيّر، قولنا عشان تقدر توصل لسجلك برقمك الجديد.</li></ul>\n<p>عايز تشوف الضمان بنفسك؟ <a href="/warranty">افحص ضمانك من هنا</a>، ولو لسه هتختار كيت: <a href="/models">اختار كيت عربيتك</a> أو <a href="https://wa.me/201147020100">كلمنا على واتساب</a>.</p>\n<h2>أسئلة شائعة</h2>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">الضمان كام سنة؟</summary><p style="margin:8px 0 0">خمس سنين من تاريخ التركيب المكتوب في سجل الضمان، ويوم الانتهاء نفسه داخل الضمان.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">الضمان بيغطي إيه بالظبط؟</summary><p style="margin:8px 0 0">عيب في التركيب أو عيب في الخامة. القطعة بتتغيّر، واللي بتدفعه رسوم التركيب.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">أنا مش لاقي سجلي في صفحة الضمان، أعمل إيه؟</summary><p style="margin:8px 0 0">جرّب نمرة العربية أو رقم الموبايل اللي الحجز اتعمل بيه أو رقم الضمان اللي في الشهادة. ولو لسه مش ظاهر، كلمنا على واتساب وإحنا ندوّر عليه.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">إزاي أستلم شهادة الضمان؟</summary><p style="margin:8px 0 0">الشهادة بتطلع مع التركيب وفيها رقم ضمان، وتنزّلها PDF من صفحة الضمان بعد ما تتأكد من السجل.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">الاستبدال في أول ٣٠ يوم؟</summary><p style="margin:8px 0 0">في أول ٣٠ يوم أي قطعة فيها مشكلة بتتستبدل. بعد كده الحالة بتتقيّم على شروط الضمان.</p></details>\n</article>',
    faqEn: [
      { q: 'How many years is the warranty?', a: 'Five years from the fitting date written in the warranty record, and the expiry day itself is included.' },
      { q: 'What exactly does the warranty cover?', a: 'A fitting defect or a material defect. The piece is replaced, and you only pay the fitting fee.' },
      { q: 'I cannot find my record on the warranty page, what do I do?', a: 'Try the plate number, the phone number the booking was made with, or the warranty number on the certificate. If it still does not show, message us on WhatsApp and we will look for it.' },
      { q: 'How do I get the warranty certificate?', a: 'The certificate is issued with the fitting and carries a warranty number; download it as a PDF from the warranty page after you check the record.' },
      { q: 'What about replacement in the first 30 days?', a: 'In the first 30 days any piece with a problem is replaced. After that the case is assessed under the warranty terms.' }
    ],
    bodyEn: '<article class="guide">\n<nav class="crumb"><a href="/">Home</a><span>›</span><span>Electronic warranty guide</span></nav>\n<h1>The electronic warranty at InShield: what it covers and how to check it</h1>\n<p>Anyone fitting a protection film asks one question before paying: what happens after a year? The film can look good on the day it is fitted, and the real question is what happens if a problem shows up months later. That is why our warranty is not a paper that gets forgotten in a drawer: every kit has an electronic record and a certificate you can check at any time.</p>\n<h2>What is an electronic warranty?</h2>\n<p>With every fitting we write a record for the car: the model and year, the pieces that were fitted, and the fitting date. That record is what the warranty is built on, and the certificate is issued from it with its own number. So the warranty is tied to the car and the pieces actually fitted, not to a verbal promise.</p>\n<h2>What does the warranty cover?</h2>\n<ul class="guide-list"><li><strong>Installation:</strong> any defect in how the pieces were fitted: a bubble, an edge that is not stuck down, or a piece that moved out of place.</li><li><strong>Material:</strong> any defect inside the film itself, such as a manufacturing fault that appears on its own with no cause from you.</li><li><strong>Duration:</strong> five years from the fitting date written in the record, and the expiry day itself is included.</li></ul>\n<h2>The first 30 days, and after 30 days</h2>\n<p>In the first 30 days after fitting, any piece with a problem is replaced. After 30 days the case is assessed under the warranty terms: if the problem is a fitting defect or a material defect, the piece is replaced, and you only pay the fitting fee.</p>\n<h2>How do you check your warranty?</h2>\n<p>From the warranty page on the site: enter the plate number, the phone number the booking was made with, or the warranty number on the certificate, and you see your record: the car, the pieces that were fitted, the fitting date, and how much of the five years is left.</p>\n<p>If you cannot find the record, try another of the three, and if it still does not show, message us on WhatsApp and we will look for it with you.</p>\n<h2>How do you get the warranty certificate?</h2>\n<p>The certificate is issued with the fitting and carries a warranty number for your car. After you check your record on the warranty page, download the <strong>PDF</strong> from the same page and keep it.</p>\n<div class="guide-photos" style="grid-template-columns:1fr"><img src="/assets/img/guides/warranty-certificate.png" alt="InShield warranty certificate form: the same layout as the certificate you receive, with no data filled in" style="aspect-ratio:auto;background:#fff" loading="lazy"></div>\n<p>This is the shape of the warranty certificate you receive; the fields are filled with the car&#39;s details.</p>\n<h2>Things worth knowing</h2>\n<ul class="guide-list"><li>The warranty is counted from the fitting date written in the record, not from the purchase date.</li><li>Damaged pieces are replaced, and you pay the fitting fee.</li><li>If your phone number changes, tell us so you can still reach your record with the new number.</li></ul>\n<p>Want to check the warranty yourself? <a href="/warranty">Check your warranty here</a>, and if you are still choosing a kit: <a href="/models">choose your car&#39;s kit</a> or <a href="https://wa.me/201147020100">message us on WhatsApp</a>.</p>\n<h2>Frequently asked questions</h2>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">How many years is the warranty?</summary><p style="margin:8px 0 0">Five years from the fitting date written in the warranty record, and the expiry day itself is included.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">What exactly does the warranty cover?</summary><p style="margin:8px 0 0">A fitting defect or a material defect. The piece is replaced, and you only pay the fitting fee.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">I cannot find my record on the warranty page, what do I do?</summary><p style="margin:8px 0 0">Try the plate number, the phone number the booking was made with, or the warranty number on the certificate. If it still does not show, message us on WhatsApp and we will look for it.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">How do I get the warranty certificate?</summary><p style="margin:8px 0 0">The certificate is issued with the fitting and carries a warranty number; download it as a PDF from the warranty page after you check the record.</p></details>\n<details class="guide-faq" style="border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer;font-weight:600">What about replacement in the first 30 days?</summary><p style="margin:8px 0 0">In the first 30 days any piece with a problem is replaced. After that the case is assessed under the warranty terms.</p></details>\n</article>',
  },
};
