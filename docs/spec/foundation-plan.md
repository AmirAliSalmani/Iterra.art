# Spec snapshot: Fractal site foundation plan

> Snapshot taken 2026-12-09 from https://claude.ai/artifact/CpJCDp8q72ShN4A4bMkcGA. The live doc wins where this differs.

# Fractal site foundation plan
2026-12-09 · AmirAli Salmani

## Summary
We build a fast, beautiful fractal site where every fractal renders live on the visitor's own GPU, the site itself is static and nearly free to host, and money comes from a pro tier, donations, prints and light ads, all payable in crypto.
The two earlier versions failed on three things this plan fixes up front:
A plain UI. This time the look is designed first: live animated fractals behind every page, dark glassy panels, smooth motion. See Visual and UI direction.
A sandbox that wasn't the goal. This time the sandbox is the product's core, designed around live sliders, presets and sharing, with custom formulas added in a later release.
No money plan. This time monetization is built into the roadmap from v1, with payment options that need no credit card.
Core decisions proposed:
Rendering stays on the visitor's device (WebGPU, with WebGL2 fallback). Quality is protected with deep-zoom math, not by moving work to a server.
The site is a static web app, hosted free on a CDN. A very small backend only handles accounts, pro unlocks and payments.
v1 ships the Mandelbrot family plus the best-known classic fractals. 3D and custom formulas follow in later releases.
Every fractal page serves three depths of explanation, so students, curious adults and enthusiasts all get what they need.

## Decisions so far
Topic
 | Decision
 | 
Payments
 | Crypto only. There is no bank or PayPal account, so no card checkout for now
 | 
Country
 | Not shared. We pick providers that work worldwide; checking local rules on crypto income stays with you
 | 
Look
 | Dark by default (changed 2026-12-09: the white background strained the eyes): a deep violet night background, colourful fractals, slow movement. A dimmer warm light theme is one click away
 | 
UI bar
 | Clean, niche and outstanding: something that touches people and keeps them entertained
 | 
Ads
 | Allowed, but never annoying: a rich, full experience comes first
 | 
Income goal
 | Pay for hosting plus a modest personal income
 | 
Accounts
 | Email sign-in (one-time login link, no passwords)
 | 
Language
 | English at launch
 | 
Pro prices
 | $4 per month, $36 per year, $79 lifetime, to test
 | 
Name and domain
 | Iterra at iterra.art (iterra.com is taken)
 | 
Launch date
 | None fixed
 | 
Pro video
 | Auto-zoom video download moves into v1 as the headline pro feature
 | 
Market
 | Benchmark existing tools and build for the gaps (see Competitive landscape)
 | 

## Architecture
The visitor's own GPU renders every fractal; the cloud only serves files and handles accounts and payments, which keeps hosting near $0 at any traffic level.
Because the heavy work never touches a server, a viral day costs nothing extra in hosting.

## Tech stack
The stack is chosen so the site costs almost nothing to run, loads fast, ranks in search, and keeps the heavy math on the GPU.
Layer
 | Choice
 | Why
 | 
Site framework
 | Astro with Svelte components
 | Lesson pages ship as plain static HTML (fast, good for search); interactive parts load only where needed
 | 
Language
 | TypeScript
 | One language across site, renderer and backend; fewer bugs than plain JS
 | 
Renderer
 | Own engine: WebGPU (WGSL shaders) with WebGL2 fallback
 | WebGPU gives compute shaders and better precision tricks; fallback covers older browsers and phones
 | 
High-precision math
 | WebAssembly module in a Web Worker
 | Computes deep-zoom reference orbits without freezing the page
 | 
Hosting
 | Cloudflare Pages (static)
 | Free tier, global CDN; no server to maintain
 | 
Backend
 | Cloudflare Workers + D1 database
 | Accounts, pro unlocks, payment webhooks; free tier covers early traffic
 | 
Payments
 | NOWPayments first, BTCPay Server later
 | Crypto checkout without a credit card (details in Payments)
 | 
Content
 | MDX lesson files in the repo
 | Lessons are text files with live fractal widgets dropped in
 | 
Sign-in
 | Email login links (no passwords)
 | Simple for visitors; no passwords to leak
 | 
Video export
 | WebCodecs, encoded in the browser
 | Auto-zoom videos render on the visitor's GPU, so no video server is needed
 | 
Analytics
 | Cloudflare Web Analytics
 | Free, no cookies, no consent banner
 | 
The renderer is a separate package inside the repo, so the same engine powers the animated backgrounds, the lesson widgets and the sandbox.

## Rendering quality
Running on the visitor's GPU does not have to cost quality: the engine switches to stronger math as you zoom, so images stay sharp from the first view down to very deep zooms.
Precision tiers, chosen automatically by zoom depth:
Tier
 | Typical zoom reach
 | How it works
 | 
Single precision
 | up to about 10^5
 | Plain GPU float; fastest, used for backgrounds and shallow views
 | 
Double-float
 | up to about 10^13
 | Two GPU floats emulate one double
 | 
Perturbation
 | 10^13 and far beyond
 | One exact reference orbit is computed in WebAssembly; the GPU computes only small differences from it, with glitch detection and rebasing
 | 
Extended exponent
 | beyond 10^300
 | Adds a separate exponent so numbers never underflow; enthusiast territory
 | 
Other quality rules:
Progressive refinement. While you drag or zoom, a fast low-resolution preview; when you stop, it sharpens in passes to full resolution with anti-aliasing.
Smooth colouring. Continuous escape-time colouring and distance estimation, so there is no banding and thin filaments stay visible.
Device tiers. The engine measures the device on first load and picks a quality level. Users can override it.
Exports. Screenshots at screen size are free. Large exports (8K and up, rendered in tiles) and zoom videos are pro features and also feed the print shop.
Being a good guest. Background animations cap at 30 fps, pause when the tab is hidden, and respect the reduced-motion setting, so the site doesn't drain laptops or phones.

## Visual and UI direction
The look is "a calm window into infinite detail": colourful live fractals move slowly across a clean white page, and the interface floats over them in clean, quiet panels so the fractals stay the star.
Living backgrounds. Every page has a real-time fractal behind it, slowly zooming or morphing. The home page opens with a Julia set whose shape follows the mouse (or phone tilt), so visitors are playing within a second.
Zoom as navigation. Moving between pages zooms into the next fractal instead of a plain page swap.
Light, airy base. Clean white background, so the colourful fractals glow against it. One signature gradient per fractal family, soft translucent panels, generous spacing. A dark mode is one click away for night use and deep zooms.
Typography. One modern sans-serif for the interface, a clean math font for formulas.
Motion with restraint. Smooth easing on panels and sliders; nothing bounces or flashes. Reduced-motion users get still images.
Mobile first-class. Pinch to zoom, bottom sheet for controls, lighter quality tier by default.
Before coding, the next step is a design system (colours, type, spacing, components) and mock-ups of the home page, a lesson page and the sandbox, so you can approve the look before anything is built.

### Design brief
Iterra should make people feel wonder, curiosity and beauty, with an artistic and mathematical personality. It is designed desktop-first.
Area
 | Decision
 | 
Logo
 | Wordmark "Iterra" plus a small spiral mark drawn from a real fractal (may change later)
 | 
Tagline
 | "Zoom into infinity" for now. "To infinity and beyond" is Buzz Lightyear's famous catchphrase, so we avoid it
 | 
Domain
 | iterra.art
 | 
Fractal colours
 | Jewel tones (deep teal, violet, gold) by default; users can switch
 | 
Accent colour
 | Deep violet for buttons and links, gold for highlights
 | 
Background
 | Deep violet night by default on every device (owner decision 2026-12-09); a dimmer warm off-white light theme with a manual switch
 | 
Fonts
 | Elegant serif for headings (Fraunces), clean sans-serif for text (Inter); both free
 | 
Motion
 | Slow or barely moving (exact speed tuned later); slow zoom plus gentle morphing; no colour cycling
 | 
Interaction
 | Home background follows the mouse; lessons animate as you scroll; main pages zoom into each other, other changes fade
 | 
Sound
 | None (fractal sounds are a future idea)
 | 
Phones
 | Calmer motion by default, full motion as an option
 | 
Home page
 | Opens on a live Julia set that follows the mouse. "Start exploring" with "Learn" beside it. Then the daily dive, lesson paths, gallery and a quiet pro section
 | 
Daily feature
 | "Daily Dive": a named location each day with a small activity, such as "find the hidden mini-Mandelbrot" or "recolour it your way"
 | 
Sandbox
 | Right panel (bottom drawer on phones); beginner and advanced modes; controls fade when idle; formula shown live; presets plus gradient editor; undo and "surprise me"
 | 
Lessons
 | Storyteller voice, text with animations, about 3 minutes for the first layer, progress ticks and a few badges, paths by difficulty, no mascot
 | 
History
 | A short story of the person behind each fractal, with a fractal-art portrait of them, made from public-domain photos
 | 
Community
 | No likes or comments in v1; share links with preview images from v1; weekly challenges from v2
 | 
Pro
 | Promoted gently: small badges and an offer at export. Free videos are 10 seconds with a small corner logo. Opt-in supporters wall
 | 
Never
 | Pop-ups, annoying ads, autoplay sound
 | 
Accessibility
 | Colour-blind-safe palettes, full keyboard control, captions
 | 
Style references to study, since none were given: Bartosz Ciechanowski's interactive explainers for teaching through live visuals, 3Blue1Brown for maths storytelling, Apple product pages for scroll-driven motion, and Stripe for soft, polished gradients.

## Fractal catalogue and release roadmap
v1 ships the Mandelbrot family and the best-known classics with lessons, the slider sandbox and pro; each later release adds fractals and one big feature.
Releases are ordered by what people know best and what the engine can reuse. v1 is fixed: anything new goes into a later release so the site actually launches. Dates get set once you've answered the open questions.

## Learning content
Every fractal page has three layers on the same page, so one site serves students, curious adults and enthusiasts without splitting into three sites.
Layer
 | For
 | What it holds
 | 
See it
 | Curious adults, first-time visitors
 | A 60-second animated story: what it is, where it shows up in nature or art, one thing to try. No formulas.
 | 
Understand it
 | Students
 | Step-by-step interactive walkthrough at high-school level: iterate a point by hand, watch it escape, build the picture pixel by pixel. Short quiz at the end.
 | 
Go deeper
 | Enthusiasts
 | Full formulas, dimension and proofs, rendering tricks, history, links to papers.
 | 
Alongside the fractal pages:
Guided tours. Narrated autopilot zooms to famous locations (Seahorse Valley, Elephant Valley, mini-Mandelbrots).
Concept pages. Self-similarity, fractal dimension, complex numbers, iteration, chaos. Each fractal page links to them.
Glossary. Hover any term for a one-line definition.
Teacher pack (later). Printable worksheets and a lesson plan per fractal. A possible paid product for schools.

## Sandbox design
The sandbox is a full-screen live canvas with a collapsible control panel: every change re-renders instantly, so people learn by playing.
v1 controls (sliders and pickers):
Fractal type and variant (for example Mandelbrot power 2 to 8, Burning Ship, Tricorn)
Parameters: c for Julia sets, iterations, escape radius, power, angle and scale for geometric fractals, recursion depth for L-systems
Colour: palette editor with gradient stops, cycling speed, smooth or banded, orbit-trap styles
View: precise coordinates and zoom, a mini-map showing where you are, undo and redo
Presets: a curated gallery of starting points per fractal
Share: every view is a link that reopens exactly that image, plus one-click screenshot
Linked views: a Mandelbrot beside its Julia set, where clicking the Mandelbrot sets the Julia's ci would also consider users or pro users downloading an iterational auto zoom in video cause they're beautiful
Auto-zoom video: pick any spot, press record, and download a smooth zoom video into it (short and watermarked for free users, full length and clean for pro)
Later releases:
Keyframe animator. Set two or more views and render the zoom or morph between them (video export is pro).
Formula editor. People type a formula such as z^3 + c or sin(z) * c in a safe maths language. The site checks it and compiles it to a GPU shader. Raw shader code is never accepted, which keeps it safe and lets it work on every device.
Community gallery. Publish, like and remix other people's creations.

## Competitive landscape
No existing tool combines teaching, a polished browser experience, animation and an easy sandbox; that combination is our gap.
Tool
 | Type
 | Strong at
 | Weak at
 | 
Ultra Fractal
 | Desktop, paid
 | Formula editor, colouring, animation
 | Steep learning curve, no teaching
 | 
Kalles Fraktaler
 | Desktop
 | Extreme deep zoom (perturbation)
 | Expert-only interface
 | 
Mandelbulber, Mandelbulb3D
 | Desktop, free
 | 3D fractals, animation
 | Hard first sessions, slow renders
 | 
Chaotica
 | Desktop
 | Flame fractals, video export
 | Art tool, no explanation
 | 
Fractint
 | Desktop, legacy
 | Huge formula library
 | Dated UI, hard for newcomers
 | 
Shadertoy
 | Browser
 | Live GPU code, community
 | Code only, no sliders
 | 
Fractals.io, CHAOS
 | Browser
 | Instant parameter preview
 | Limited formulas, no lessons
 | 
Zooming Fractal
 | Browser, free
 | Deep zoom, share links
 | Mandelbrot only, no teaching
 | 
What we take from this:
Teaching is the open lane. None of these tools explains what you are looking at. Our three-layer lessons are the main difference.
Video is a desktop-only strength today. One-click auto-zoom videos in the browser are rare, which makes them a strong pro feature and a growth engine.
Formula editing means code or complex desktop apps. A safe, guided formula editor in the browser (v3) fills a real gap.
Beauty sells. Most tools look technical. A light, polished, animated site stands out at first glance.
The lists above come from review roundups with paid placements, so treat them as a starting map. A hands-on test of the top five, noting first-minute experience and speed, is the first task once coding starts.

## Business plan
The model is freemium: everything educational stays free forever, and money comes from people who want to create, keep and print beautiful fractal images.
Positioning. The most beautiful place on the web to learn and play with fractals. Existing explorers are either pretty but shallow, or powerful but built for experts with dated interfaces. We combine polish, depth and teaching.
Growth engine. Fractal zoom videos do well on short-video platforms. Every free share link and watermarked video brings people back to the site. Lesson pages bring search traffic from students.
Free vs pro:
Feature
 | Free
 | Pro
 | 
All fractals, lessons and tours
 | Yes
 | Yes
 | 
Sandbox at screen resolution
 | Yes
 | Yes
 | 
Share links and screenshots
 | Yes
 | Yes
 | 
Exports at 8K and larger
 | No
 | Yes
 | 
Zoom and morph video export
 | Short, watermarked
 | Full length, no watermark
 | 
Saved creations
 | 10
 | Unlimited, with folders
 | 
Custom palettes and presets library
 | Basic
 | Full
 | 
Ads on lesson pages
 | Light
 | None
 | 
Early access to new fractals
 | No
 | Yes
 | 
Revenue streams, in launch order:
Stream
 | Starts
 | Proposed price
 | Notes
 | 
Donations
 | v1
 | Any amount
 | Crypto wallets plus a supporter wall; cheapest to set up
 | 
Pro tier
 | v1
 | $4 per month, $36 per year, or $79 lifetime
 | Lifetime suits crypto buyers who dislike renewals
 | 
Ads
 | v1, lesson pages only
 | n/a
 | One static, clearly labelled slot at the end of each lesson. No pop-ups, no video or moving ads, none on the home page or in the sandbox; pro removes it. A-Ads first because it pays in Bitcoin
 | 
Digital downloads
 | v2
 | $3 to $10 per pack
 | Wallpaper packs, ultra-high-res images
 | 
Prints
 | v2
 | Set by print partner
 | Print-on-demand shop using pro-quality exports
 | 
Teacher packs and school licences
 | v3
 | Per class or per school
 | Higher value; needs invoicing
 | 
The prices above are starting proposals to test, not research-backed figures. i don't want to make the adds annoying, i want the user to have a rich and full experience while i make some money to host the website and make some money for myself. not that much but yet an income. 

## Getting paid without a credit card
Start with NOWPayments for checkout and pro subscriptions, priced in stablecoins (USDT or USDC) so income doesn't swing with crypto prices. Add BTCPay Server later for zero-fee Bitcoin and Lightning once traffic justifies running it.
Option
 | Use
 | Fees
 | Caveats
 | 
NOWPayments
 | Pro checkout, subscriptions, donations
 | From 0.5% (single-currency, business) or 0.6% (individual); about 0.5% more when converting between coins (CoinGape)
 | Can start without KYC; verification lowers fees. Auto-renewals work only through a ChangeNOW balance, otherwise customers pay each cycle by hand. $20 minimum withdrawal reported.
 | 
BTCPay Server
 | Bitcoin and Lightning payments, donations
 | 0% (network fees only)
 | Needs a server (under $10 per month) or a third-party hosted instance; some technical setup. Non-custodial, no KYC.
 | 
CoinGate
 | Backup gateway
 | 1% plus 0.1% conversion (CoinGape)
 | €10 minimum withdrawal
 | 
A-Ads
 | Ads on lesson pages
 | Network keeps 20% of ad spend
 | Pays in Bitcoin, 0.001 BTC minimum; no traffic minimum; no cookies, so no consent banner needed
 | 
Plain wallet addresses
 | Donations
 | Network fees only
 | Simplest; no receipts or supporter tracking
 | 
Avoid these two, which closed recently:
Coinbase Commerce shut down for merchants outside the US and Singapore on 31 March 2026; Coinbase Business replaced it (MoonPay, a competitor's account).
Lemon Squeezy no longer accepts new sign-ups and shuts down on 31 March 2027 (its docs).
Checkout is crypto only, since there is no bank or PayPal account for card payouts. To keep sales up anyway:
Accept many coins plus stablecoins, so most crypto holders can pay from the wallet they already have.
Offer the lifetime plan prominently, because crypto renewals are clumsy.
A short "How to pay with crypto" help page for first-timers.
Revisit card payments if a payout account becomes available later.
All payment code sits behind one small internal interface, so a provider can be swapped in a day if it changes terms or shuts down.

## Costs and revenue scenarios
Running costs start near $15 a year (just the domain), because hosting and the backend fit inside free tiers until traffic is large.
Cost
 | Amount
 | When
 | 
Domain name
 | About $10 to $15 per year
 | Launch
 | 
Hosting and backend (Cloudflare free tiers)
 | $0
 | Launch until heavy traffic
 | 
Paid Cloudflare Workers plan
 | About $5 per month
 | When free limits are reached
 | 
Server for BTCPay
 | Under $10 per month
 | Optional, later
 | 
Payment fees
 | About 0.5% to 1% of sales
 | Per sale
 | 
Illustrative monthly revenue at three traffic levels. These are planning assumptions, not research: pro sign-ups of 0.2% to 0.4% of monthly visitors at $4, plus rough donation, ad and shop figures.
Monthly visitors
 | Pro subscribers
 | Pro
 | Donations
 | Ads
 | Shop
 | Total per month
 | 
5,000
 | 10
 | $40
 | $20
 | $5
 | $0
 | about $65
 | 
50,000
 | 150
 | $600
 | $100
 | $50
 | $100
 | about $850
 | 
250,000
 | 1,000
 | $4,000
 | $300
 | $300
 | $500
 | about $5,100
 | 
The site covers its own costs from the first few supporters. Reaching real income depends on traffic, which is why short zoom videos and search-friendly lessons are part of the plan from day one.
we should benchmark everything and see what the market still misses or has a real space to grow. 

## Risks
Risk
 | Effect
 | Plan
 | 
Crypto-only checkout
 | Fewer paying visitors
 | Many coins and stablecoins, a lifetime plan, and a pay-with-crypto help page
 | 
Payment provider changes or closes
 | Checkout stops
 | One internal payment interface; a backup gateway ready
 | 
Weak or old devices
 | Slow or ugly rendering
 | Automatic quality tiers and WebGL2 fallback; test on a cheap phone every release
 | 
Scope creep, as in earlier versions
 | Never launching
 | Fixed v1 list below; anything new goes to a later release
 | 
Low traffic
 | Little income
 | Video and search growth plan from day one
 | 
Tax and legal rules in your country
 | Fines or blocked accounts
 | Check local rules for crypto income before charging money
 | 

## Open questions before coding
Which country do you live in? Payment providers and tax rules depend on it.
Do you have a bank account or PayPal that can receive payouts? If yes, card payments become possible without a credit card.
Do you have a name or domain in mind for the site?
Is the dark, deep-space look right, or do you picture something else (light, colourful, retro)?
Should accounts use email sign-in, crypto-wallet sign-in, or both?
English only at launch, or other languages too?
Are the proposed pro prices ($4 per month, $36 per year, $79 lifetime) comfortable?
Are light ads on lesson pages acceptable, or should the site stay ad-free?
How much time per week can you give, and will you code alongside or mainly review?
Is there a target launch date?

## Still open
Name. Iterra, at iterra.art.
Skills. frontend-design for building the animated pages; design-system for colours, type and components; ux-copy for wording; design-critique and accessibility-review to check mock-ups.
Pro prices. Kept as proposed; revisit after the first month of sales.
Design details. 45 questions in , to answer before any mock-ups.

## Sources
CoinGape: crypto payment gateway fees, 2026
NOWPayments: automatic renewals and account controls
BTCPay Server vs others
MoonPay: Coinbase Commerce shutdown guide
Lemon Squeezy fees
Coinbound: A-Ads review

---

# Design questions
These 45 questions pin down the design before any mock-ups. Each has my suggestion: write "ok" to accept it, or your own answer. Skip any you don't care about and I'll use the suggestion.

## A. Feeling and brand
#
 | Question
 | My suggestion
 | Your answer
 | 
1
 | Which three words should visitors feel?
 | Wonder, calm, curiosity
 | 
 | 
2
 | Personality: playful, scientific, artistic or premium?
 | Artistic first, with scientific depth underneath
 | 
 | 
3
 | Any websites or apps (any field) whose look you love? Paste links.
 | Apple product pages, Stripe, Linear for clean polish
 | 
 | 
4
 | What do you dislike on websites?
 | Pop-ups, clutter, cookie walls, autoplay sound
 | 
 | 
5
 | Logo: a word only, or a symbol too?
 | Wordmark "Iterra" plus a small spiral mark drawn from a real fractal
 | 
 | 
6
 | Tagline?
 | "Zoom into infinity"
 | 
 | 
7
 | Domain: .com only, or is .art, .io or .app fine?
 | Try iterra.com first, then iterra.art
 | 
 | 

## B. Colour and type
#
 | Question
 | My suggestion
 | Your answer
 | 
8
 | Fractal colour style: vivid rainbow, pastel, jewel tones, or one colour plus an accent?
 | Jewel tones (deep teal, violet, gold) by default; users can switch
 | 
 | 
9
 | One brand accent colour for buttons and links?
 | Deep violet
 | 
 | 
10
 | Background: pure white or a warm off-white?
 | Warm off-white, softer on the eyes
 | 
 | 
11
 | Font mood: modern geometric, friendly rounded, or elegant serif headings?
 | Elegant serif headings, clean sans-serif body
 | 
 | 
12
 | Dark mode: follow the device setting, or a manual switch only?
 | Follow the device, with a manual switch
 | 
 | 

## C. Motion and animation
#
 | Question
 | My suggestion
 | Your answer
 | 
13
 | Background speed: barely moving, slow drift, or clearly moving?
 | Slow drift
 | 
 | 
14
 | Which motions? Zoom, colour cycling, morphing between fractals, rotation
 | Slow zoom plus gentle morphing; no colour cycling (can feel flashy)
 | 
 | 
15
 | Should backgrounds react to the visitor? Mouse, scroll, phone tilt, or not at all
 | Mouse and tilt on the home page; scroll on lessons
 | 
 | 
16
 | Page changes: zoom into the next page, fade, or instant?
 | Zoom on main pages, fade elsewhere
 | 
 | 
17
 | Sound: none, optional ambient music, or sound that reacts to the fractal?
 | Optional ambient sound, off by default
 | 
 | 
18
 | Lessons: animations triggered as you scroll?
 | Yes, scroll-driven storytelling
 | 
 | 
19
 | On phones: full motion, or calmer to save battery?
 | Calmer by default, full motion as an option
 | 
 | 

## D. Home page
#
 | Question
 | My suggestion
 | Your answer
 | 
20
 | What should the first five seconds show? A live Julia set following the mouse, an automatic zoom tour, or a gallery wall
 | Live Julia set that follows the mouse
 | 
 | 
21
 | Main button: "Start exploring", "Learn", or "Take the tour"?
 | "Start exploring", with "Learn" beside it
 | 
 | 
22
 | Which sections below the top? Fractal of the day, gallery, lesson paths, pro pitch, supporters
 | Fractal of the day, lesson paths, gallery, a quiet pro section
 | 
 | 
23
 | A daily featured zoom ("Fractal of the day")?
 | Yes, it gives people a reason to return
 | 
 | 

## E. Sandbox
#
 | Question
 | My suggestion
 | Your answer
 | 
24
 | Where do the controls sit? Right side panel, bottom drawer, or floating cards
 | Right panel on desktop, bottom drawer on phones
 | 
 | 
25
 | Separate beginner and advanced modes?
 | Yes: beginner shows 4 to 5 sliders, advanced shows everything
 | 
 | 
26
 | Hide all controls for a clean full-screen view?
 | Yes, controls fade when the mouse is still
 | 
 | 
27
 | Show the formula on screen, updating live as sliders move?
 | Yes, it links play to learning
 | 
 | 
28
 | Colour editor: preset palettes only, or a full gradient editor?
 | Presets for beginners, gradient editor in advanced mode
 | 
 | 
29
 | Saved creations: private, or public profiles too?
 | Private in v1, public gallery in v3
 | 
 | 
30
 | Undo history and a "surprise me" random button?
 | Both
 | 
 | 

## F. Lessons
#
 | Question
 | My suggestion
 | Your answer
 | 
31
 | Writing voice: friendly teacher, storyteller, or textbook?
 | Storyteller who becomes a friendly teacher in the deeper layers
 | 
 | 
32
 | Narration: text with animations, voice-over, or video?
 | Text with animations at launch; voice-over later
 | 
 | 
33
 | Lesson length for the first layer?
 | About 3 minutes
 | 
 | 
34
 | Quizzes, badges and progress tracking?
 | Light: progress ticks and a few badges, no scores
 | 
 | 
35
 | Order lessons by difficulty or by topic?
 | Learning paths by difficulty, with a topic index
 | 
 | 
36
 | A guide character or mascot?
 | No mascot; the fractals are the characters
 | 
 | 
37
 | History and the people behind fractals (Mandelbrot, Koch, Sierpinski)?
 | Yes, a short story in each lesson
 | 
 | 

## G. Community and sharing
#
 | Question
 | My suggestion
 | Your answer
 | 
38
 | Likes and comments on shared creations in v1?
 | Not in v1; avoids moderation work early
 | 
 | 
39
 | Share links with a preview image for social apps?
 | Yes, from v1
 | 
 | 
40
 | Weekly challenges (for example "find the most beautiful spot")?
 | From v2
 | 
 | 

## H. Pro and money
#
 | Question
 | My suggestion
 | Your answer
 | 
41
 | How strongly should pro be promoted?
 | Gently: a small badge on pro features and an offer when someone exports
 | 
 | 
42
 | Free video length and watermark?
 | 10 seconds with a small corner logo
 | 
 | 
43
 | A public supporters wall with names?
 | Yes, opt-in
 | 
 | 

## I. Devices and access
#
 | Question
 | My suggestion
 | Your answer
 | 
44
 | Design desktop-first or phone-first?
 | Desktop-first for the sandbox, phone-first for lessons
 | 
 | 
45
 | Accessibility extras: colour-blind-safe palettes, keyboard controls, captions?
 | All three
 | 
 | 
