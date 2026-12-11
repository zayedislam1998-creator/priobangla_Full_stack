# ইমপ্লিমেন্টেশন প্ল্যান: লেগ্যাসি বিল্ডার রেশিও কনসলিডেশন, মোবাইল ব্যানার এবং প্রজেক্ট শোকেস রিফাইনমেন্ট

এই প্ল্যানটি আপনার পাঠানো মোবাইল স্ক্রিনশট (`priobangla.org`), ভয়েস নোট এবং কোডবেসের পূর্ণ অডিটের ওপর ভিত্তি করে প্রজেক্ট রুটে সংরক্ষণ করা হয়েছে, যাতে যেকোনো সময় সহজে খুঁজে পাওয়া যায়।

---

## ০. তাৎক্ষণিক ফিক্স সম্পন্ন: মোবাইলে `4:1` / নির্ধারিত রেশিও অ্যাক্টিভেশন

**কেন মোবাইলে রেশিও এপ্লাই হচ্ছিল না (Root Cause):**
1. `styles/globals.css`-এ `.home-banner-frame` মোবাইলে (`< 640px`) হার্ডকোডেড `--home-banner-ratio: 2 / 1;` সেট করে রাখত, শুধু `>= 640px` (PC/ট্যাবলেট) স্ক্রিনে `--banner-ratio` (যেমন `4:1`) ব্যবহার করত।
2. `components/home/HomeVisualSliders.tsx`-এ `HomeWideSlider` মোবাইলের জন্য `boxRatio = 2` হার্ডকোড করে রেখেছিল—ফলে পিসির `4:1` রেশিও থাকলেও মোবাইল ফ্রেম জোর করে `2:1` হয়ে যেত এবং `ratioMismatch > 1.08` ট্রিগার করে ছবি ছোট করে উপরে-নিচে ধূসর ব্লার তৈরি করত।
3. `components/gallery/aspectRatios.ts`-এর `bannerSizeClass`-ও `ratio-4-1`, `ratio-standard`, `ratio-16-5`, `ratio-21-9`-এর জন্য মোবাইলে `aspect-[2/1]` / `aspect-[16/9]` দিয়ে ওভাররাইড করত।

**যা ঠিক করা হয়েছে:**
- `.home-banner-frame` এখন পিসি ও মোবাইল **উভয় স্ক্রিনেই** `var(--banner-ratio)` ও `height: auto` ব্যবহার করবে।
- `HomeWideSlider` এখন মোবাইল ও পিসি সব জায়গায় `referenceWidth / Math.max(120, slider.height)` (নির্ধারিত আসল রেশিও) দিয়ে `boxRatio` হিসাব করবে।
- `bannerSizeClass`-এর সব ব্যানার রেশিও এখন মোবাইল ও পিসি দুই জায়গাতেই সরাসরি `aspect-[4/1]`, `aspect-[1792/500]`, `aspect-[16/5]`, `aspect-[21/9]` এপ্লাই করবে।

---

## ১. কোডবেসে পাওয়া ডুপ্লিকেট ও দুর্বল কানেকশন (Audit Findings)

1. **একই সেটিংয়ের ডাবল/ডুপ্লিকেট কন্ট্রোল (`DisplayFormHeader.tsx` বনাম `GalleryManager.tsx`):**
   - `components/manager/galleryBuilder/DisplayFormHeader.tsx`-এর ওপরের `Options` পপওভার মেনুতে `Smart Slider`, `Banner Gallery`, `Tabs Gallery`, `Grid Gallery` ও `Video Playlist`-এর স্টাইল, কলাম, রেশিও/শেপ, ফিট, ট্রানজিশন, স্পিড, ম্যাক্স আইটেম এবং মোবাইল লেআউট রাখা আছে।
   - ঠিক একই কন্ট্রোলগুলো নিচে `components/manager/GalleryManager.tsx`-এর `ThemePresetPicker` বার-এ আবারও আছে। ফলে দুই জায়গা থেকে সেটিংস কনফ্লিক্ট ও বিভ্রান্তি তৈরি হয়।
2. **`Wide Slider`-এ একক রেশিও ড্রপডাউন না থাকা ও কনফ্লিক্টিং সাইজিং (`WideSliderBuilder.tsx` বনাম `HomeVisualSliders.tsx`):**
   - `WideSliderBuilder.tsx`-এ স্ট্যান্ডার্ড Aspect Ratio ড্রপডাউনের বদলে `Width Mode` (`Full` vs `Boxed`), `Canvas height` স্লাইডার + ইনপুট + ৩টি পিল, `Smart crop focus` এবং `FocusPointPicker` একসাথে আছে।
   - `HomeVisualSliders.tsx`-এ `Full` মোডে `1792px` আর `Boxed` মোডে `870px` ধরে রেশিও হিসাব হয়, এবং `HomePage.tsx` `fluid` প্রপ দিলেও `PageBuilderPrelude.tsx` `fluid` ছাড়া রেন্ডার করে।
3. **প্রজেক্ট শোকেসে (`ActionProjectGadget.tsx`) অসামঞ্জস্যপূর্ণ কার্ড ফ্রেম, কর্নার বাটন জঞ্জাল ও মোবাইল অনুপাত সমস্যা:**
   - `components/project/ActionProjectGadget.tsx`-এ ডিফল্ট `auto` ফ্রেমিং ডিজাইনভেদে `16:10` বা `3:4` নেয়। ইমেজ কন্টেইনারে `object-contain p-1.5 pb-4` ও `opacity-30 blur-xl` ব্যাকড্রপ থাকে, যার ফলে দুই পাশে বা উপরে-নিচে ধূসর-ব্লার বার দেখা যায়।
   - তিনটি কার্ড ডিজাইনেই (`OverlapGalleryCard`, `FlyerPoster3DCard`, `EditorialSpotlightCard`) কর্নারে `Maximize2` (ফুল-স্ক্রিন জুম বাটন) ও ডট ইন্ডিকেটর পিল থাকায় কার্ডের ছবি অযথা ঢেকে যায়।
   - মোবাইলে ২-কলাম গ্রিডে ছবি খুব ছোট দেখাচ্ছে ("পিচ্চি পিচ্চি"), অথচ নিচের হেডলাইন ও বড় পিংক `View Project` বাটন বেশি জায়গা নিচ্ছে।

---

## ২. পরবর্তী ধাপের প্ল্যান — পার্ট ১: ইউনিফায়েড রেশিও সিস্টেম ও মোবাইল ব্যানার অপশন

### ক. সিঙ্গেল-সোর্স-অফ-ট্রুথ UI (কোনো ডুপ্লিকেট বা কনফ্লিক্ট নয়)
- **`DisplayFormHeader.tsx` থেকে ডুপ্লিকেট কন্ট্রোল অপসারণ:** `Options` পপওভার থেকে সব স্টাইল, কলাম, রেশিও, ফিট, স্পিড ও মোবাইল সেটিংস সরিয়ে শুধুমাত্র Smart Loading (`viewport` / `eager` / `interaction`) রাখা হবে। সব ডিজাইন ও রেশিও কন্ট্রোল এক জায়গায় (`WideSliderBuilder` / `ThemePresetPicker` বার) থাকবে।
- **`Wide Slider` ও সব গ্যাজেটের জন্য একক Aspect Ratio ড্রপডাউন:**
  - `components/gallery/aspectRatios.ts`-কে সিঙ্গেল-সোর্স করে একটি পরিষ্কার **Aspect Ratio Dropdown** থাকবে (`8:1`, `4:1`, `21:9`, `16:5`, `16:9`, `3:2`, `4:3`, `5:4`, `1:1`, `3:4`, `4:5`, `2:3`, এবং প্রয়োজনে `Custom W:H`)।
  - যে রেশিও সিলেক্ট করবেন, পিসি ও মোবাইল বক্স সরাসরি সেই রেশিওতেই তৈরি হবে এবং ম্যাচিং ছবি কোনো ক্রপ/ধূসর বর্ডার ছাড়াই এজ-টু-এজ ফিট হবে (`PhotoEditorModal` দিয়ে আলাদা ম্যানুয়াল এডিট করা যাবে)।

### খ. মোবাইল (`< 640px`) ব্যানার রিডেবিলিটি অপশন (সিদ্ধান্তের অপেক্ষায়)
- `4:1` ব্যানার মোবাইলে (`~358px` প্রস্থ) হুবহু `4:1` এপ্লাই হলে তার উচ্চতা হবে মাত্র `~90px`—তাই লেখা পড়তে সমস্যা হতে পারে। তাই চাইলে একই সেটিংস বারে একটি ঐচ্ছিক **Mobile Display** অপশন যোগ করা যাবে:
  - `Match PC Ratio` (ডিফল্ট: হুবহু পিসির রেশিওতেই চলবে, যেমন `4:1` → `4:1`)
  - `Mobile Friendly (2:1 / 16:9)` + প্রতি স্লাইডে ঐচ্ছিক **Mobile Banner Photo** আপলোড (পিসিতে `4:1`, মোবাইলে `2:1` বা `16:9` মোবাইল-অপ্টিমাইজড ছবি—কোনো ফাঁকা বার ছাড়াই)।

---

## ৩. পরবর্তী ধাপের প্ল্যান — পার্ট ২: প্রজেক্ট শোকেস (`ActionProjectGadget`) স্ট্যান্ডার্ডাইজেশন

1. **স্ট্যান্ডার্ড প্রোডাক্ট/প্রজেক্ট/সার্ভিস কার্ড রেশিও (`4:3` ডিফল্ট):**
   - `domain/projectGadgets.ts`, `components/manager/ProjectGadgetManager.tsx`, এবং `components/project/ActionProjectGadget.tsx`-এ ডিফল্ট কার্ড ফ্রেম হবে **`4:3` (`1200 × 900 px` বা `1600 × 1200 px`)**, পাশাপাশি এক ড্রপডাউন থেকে `1:1`, `16:9`, বা `3:4` বেছে নেওয়া যাবে। নির্বাচিত রেশিও পিসি ও মোবাইল উভয় জায়গায় একইভাবে এপ্লাই হবে।
2. **কর্নার জুম বাটন, ব্লার ব্যাকড্রপ ও ওভারলেপ প্যাডিং অপসারণ:**
   - তিনটি কার্ড ডিজাইন (`OverlapGalleryCard`, `FlyerPoster3DCard`, `EditorialSpotlightCard`) থেকেই কর্নারের `Maximize2` আইকন, অপ্রয়োজনীয় ডট ওভারলে, `p-1.5 pb-4` ইনসেট, `opacity-30 blur-xl` ধূসর ব্যাকড্রপ এবং `-mt-4` ওভারলেপ কেটে দেওয়া সরানো হবে—যাতে ম্যাচিং ছবি ১০০% ক্লিন, এজ-টু-এজ এবং প্রফেশনাল দেখায়।
3. **মোবাইল ২-কলাম কার্ডের ছবির আকার ও টাইপোগ্রাফি ভারসাম্য:**
   - `4:3` এজ-টু-এজ ছবির ফলে মোবাইলে ২-কলাম কার্ডে ছবি আগের তুলনায় বড় ও স্পষ্ট হবে; কার্ডের হেডলাইন ও `View Project` বাটন আরও পরিমিত, হালকা ও স্লিম করা হবে যাতে ছবি এবং লেখার অনুপাত একদম ব্যালেন্সড থাকে।

---

## ৪. পরবর্তীতে ফটো/ব্যানার তৈরির স্ট্যান্ডার্ড মাপ

| সেকশন / গ্যাজেট | প্রস্তাবিত রেশিও | রেকমেন্ডেড ফটো সাইজ |
| :--- | :--- | :--- |
| **Wide Slider (পিসি ব্যানার)** | `4:1` (বা `16:5`) | `1920 × 480 px` বা `2048 × 512 px` (`16:5` হলে `1920 × 600 px`) |
| **Wide Slider (মোবাইল ব্যানার — ঐচ্ছিক)** | `2:1` বা `16:9` | `1200 × 600 px` বা `1280 × 720 px` |
| **Project Showcase Cards** | `4:3` (স্ট্যান্ডার্ড) | `1200 × 900 px` বা `1600 × 1200 px` |
| **Portrait Flyers (আলাদা পোর্ট্রেট সেকশনের জন্য)** | `3:4` | `900 × 1200 px` |

---

## ৫. ইমপ্লিমেন্টেশনে অন্তর্ভুক্ত ফাইলসমূহ (পরবর্তী ধাপ)

- `components/gallery/aspectRatios.ts`
- `components/manager/GalleryManager.tsx`
- `components/manager/galleryBuilder/WideSliderBuilder.tsx`
- `components/manager/galleryBuilder/DisplayFormHeader.tsx`
- `components/manager/galleryBuilder/GalleryMediaPicker.tsx`
- `components/home/HomeVisualSliders.tsx` ও `components/PageBuilderPrelude.tsx`
- `domain/projectGadgets.ts`, `components/manager/ProjectGadgetManager.tsx`, `components/project/ActionProjectGadget.tsx`
- `tests/mobile-layout.test.mjs`, `tests/gallery-normalized-contract.test.mjs`, `tests/performance-contract.test.mjs`
