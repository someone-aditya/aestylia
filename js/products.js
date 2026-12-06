/**
 * AESTYLIA — Product Catalog, Editorial Lookbook, Drops & Journal Configuration
 */
window.AESTYLIA_CONFIG = {
    announcement: "AESTYLIA — STYLE BEYOND THE ORDINARY.",
    currency: "₹"
};

window.AESTYLIA_PRODUCTS = Array.isArray(window.AESTYLIA_CATALOG_DATA) && window.AESTYLIA_CATALOG_DATA.length
    ? window.AESTYLIA_CATALOG_DATA
    : [
    {
        id: "core",
        index: "01",
        name: "AE CORE TEE",
        price: 799,
        category: "essentials",
        fitType: "tshirts",
        categoryLabel: "ESSENTIALS",
        collectionLabel: "MINIMAL COLLECTION",
        drop: "DROP 001",
        isNewArrival: true,
        badgeLabel: "NEW · DROP 001",
        fitNote: "Relaxed Classic Fit — tailored shoulder with clean everyday drape.",
        art: "AE",
        image: "assets/images/core-tee-editorial.jpg",
        secondaryImage: "assets/images/core-tee.svg",
        imageAlt: "AE Core Tee in obsidian black with crisp chest AESTYLIA print worn in studio",
        secondaryAlt: "AE Core Tee concept garment flat-lay illustration",
        gallery: [
            {
                src: "assets/images/core-tee-editorial.jpg",
                alt: "AE Core Tee in obsidian black worn in warm studio portrait",
                label: "Lookbook Studio"
            },
            {
                src: "assets/images/product-core.webp",
                alt: "AE Core Tee in obsidian black minimal studio angle",
                label: "Clean Profile"
            },
            {
                src: "assets/images/detail-necklabel.jpg",
                alt: "Woven black AESTYLIA garment neck label and combed cotton collar detail",
                label: "Woven Label"
            },
            {
                src: "assets/images/core-tee.svg",
                alt: "AE Core Tee technical flat-lay concept view",
                label: "Concept Flat-Lay"
            }
        ],
        colorLabel: "Obsidian Black · Drop 001",
        description: "A clean everyday essential, designed for your own perspective.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 1,
        specs: {
            fabricComposition: "Pending — edit in src/data/products.js",
            gsm: "Pending — edit in src/data/products.js",
            measurements: "Coming soon — edit in src/data/products.js"
        }
    },
    {
        id: "graphic",
        index: "02",
        name: "PERSPECTIVE TEE",
        price: 899,
        category: "graphic",
        fitType: "tshirts",
        categoryLabel: "GRAPHIC COLLECTION",
        collectionLabel: "GRAPHIC COLLECTION",
        drop: "DROP 001",
        isNewArrival: true,
        badgeLabel: "NEW · DROP 001",
        fitNote: "Contemporary Box Fit — structured neckline with crisp graphic balance.",
        art: "A.",
        image: "assets/images/perspective-tee-editorial.jpg",
        secondaryImage: "assets/images/perspective-tee.svg",
        imageAlt: "Perspective Tee in studio cream with architectural AESTYLIA chest frame worn in studio",
        secondaryAlt: "Perspective Tee concept garment flat-lay illustration",
        gallery: [
            {
                src: "assets/images/perspective-tee-editorial.jpg",
                alt: "Perspective Tee in studio cream worn against matte charcoal backdrop",
                label: "Lookbook Studio"
            },
            {
                src: "assets/images/product-perspective.webp",
                alt: "Perspective Tee in studio cream minimal studio angle",
                label: "Clean Profile"
            },
            {
                src: "assets/images/detail-necklabel.jpg",
                alt: "Woven black AESTYLIA garment neck label and combed cotton collar detail",
                label: "Woven Label"
            },
            {
                src: "assets/images/perspective-tee.svg",
                alt: "Perspective Tee technical flat-lay concept view",
                label: "Concept Flat-Lay"
            }
        ],
        colorLabel: "Studio Cream · Drop 001",
        description: "A graphic-inspired concept made to stand apart.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 2,
        specs: {
            fabricComposition: "Pending — edit in src/data/products.js",
            gsm: "Pending — edit in src/data/products.js",
            measurements: "Coming soon — edit in src/data/products.js"
        }
    },
    {
        id: "oversized",
        index: "03",
        name: "STUDIO OVERSIZED",
        price: 999,
        category: "streetwear",
        fitType: "oversized",
        categoryLabel: "OVERSIZED / STREETWEAR",
        collectionLabel: "STREETWEAR COLLECTION",
        drop: "DROP 001",
        isNewArrival: true,
        badgeLabel: "NEW · DROP 001",
        fitNote: "Architectural Drop-Shoulder Fit — generous chest volume and extended sleeve.",
        art: "AE",
        image: "assets/images/studio-oversized-editorial.jpg",
        secondaryImage: "assets/images/studio-oversized.svg",
        imageAlt: "Studio Oversized tee in washed charcoal with AESTYLIA print worn in brutalist concrete gallery",
        secondaryAlt: "Studio Oversized concept garment flat-lay illustration",
        gallery: [
            {
                src: "assets/images/studio-oversized-editorial.jpg",
                alt: "Studio Oversized tee in washed charcoal worn in concrete gallery",
                label: "Architectural Look"
            },
            {
                src: "assets/images/product-oversized.webp",
                alt: "Studio Oversized tee in washed charcoal minimal studio angle",
                label: "Clean Profile"
            },
            {
                src: "assets/images/detail-necklabel.jpg",
                alt: "Woven black AESTYLIA garment neck label and combed cotton collar detail",
                label: "Woven Label"
            },
            {
                src: "assets/images/studio-oversized.svg",
                alt: "Studio Oversized technical flat-lay concept view",
                label: "Concept Flat-Lay"
            }
        ],
        colorLabel: "Washed Charcoal · Drop 001",
        description: "An oversized streetwear concept with a minimal identity.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 3,
        specs: {
            fabricComposition: "Pending — edit in src/data/products.js",
            gsm: "Pending — edit in src/data/products.js",
            measurements: "Coming soon — edit in src/data/products.js"
        }
    }
];

window.AESTYLIA_CONCEPT_PIECES = [
    {
        id: "hoodie-concept",
        index: "CONCEPT 01",
        name: "AESTYLIA HOODIE CONCEPT",
        status: "CONCEPT PREVIEW ONLY — NOT RELEASED",
        colorLabel: "Obsidian Black · Unreleased Archive Study",
        image: "assets/images/hoodie-concept.jpg",
        secondaryImage: "assets/images/hoodie-concept.svg",
        imageAlt: "AESTYLIA Hoodie Concept in matte obsidian black hung in warm stone studio",
        description: "Exploratory heavyweight fleece outerwear silhouette with restrained left-chest AESTYLIA mark. Shown exclusively as a future design concept—not purchasable in Drop 001."
    }
];

window.AESTYLIA_LOOKBOOK_SPREADS = [
    {
        id: "spread-01",
        plateNumber: "PLATE 01",
        title: "BRUTALIST PROPORTIONS",
        subtitle: "DROP 001 · ARCHITECTURAL CAMPAIGN",
        caption: "Dual-silhouette study pairing deep obsidian restraint with warm cream contrast inside raw concrete architecture.",
        image: "assets/images/campaign-lookbook.jpg",
        imageAlt: "Two models wearing black and cream AESTYLIA streetwear tees in a concrete and travertine gallery",
        layout: "wide",
        featuredIds: ["core", "graphic"]
    },
    {
        id: "spread-02",
        plateNumber: "PLATE 02",
        title: "OBSIDIAN ESSENTIAL",
        subtitle: "01 · MINIMAL COLLECTION",
        caption: "Stripped back to clean shoulder lines, crisp left-chest branding, and balanced everyday wearability.",
        image: "assets/images/core-tee-editorial.jpg",
        imageAlt: "Model in obsidian black AE Core Tee against warm cream plaster wall",
        layout: "portrait",
        featuredIds: ["core"]
    },
    {
        id: "spread-03",
        plateNumber: "PLATE 03",
        title: "FRAMED PERSPECTIVE",
        subtitle: "02 · GRAPHIC COLLECTION",
        caption: "Architectural box framing sets the studio cream surface in stark contrast against matte charcoal.",
        image: "assets/images/perspective-tee-editorial.jpg",
        imageAlt: "Model in cream Perspective Tee with framed AESTYLIA chest typography",
        layout: "portrait",
        featuredIds: ["graphic"]
    },
    {
        id: "spread-04",
        plateNumber: "PLATE 04",
        title: "CONCRETE VOLUME",
        subtitle: "03 · OVERSIZED / STREETWEAR",
        caption: "Washed charcoal drop-shoulder drape cut for movement, calm posture, and unhurried street presence.",
        image: "assets/images/studio-oversized-editorial.jpg",
        imageAlt: "Model leaning against brutalist concrete pillar wearing Studio Oversized charcoal tee",
        layout: "portrait",
        featuredIds: ["oversized"]
    },
    {
        id: "spread-05",
        plateNumber: "PLATE 05",
        title: "ATELIER DETAIL",
        subtitle: "CONSTRUCTION · WOVEN IDENTITY",
        caption: "Matte woven neck labelling stitched cleanly into high-density ribbed collar binding.",
        image: "assets/images/detail-necklabel.jpg",
        imageAlt: "Macro studio photograph of woven black AESTYLIA collar neck label on black and cream jersey",
        layout: "landscape",
        featuredIds: ["core", "oversized"]
    }
];

window.AESTYLIA_JOURNAL_ARTICLES = [
    {
        slug: "beyond-the-ordinary-philosophy",
        index: "ESSAY 01",
        category: "IDENTITY",
        categoryLabel: "Brand Philosophy",
        author: "AESTYLIA Studio Editorial",
        publishedDate: "March 2026",
        readTime: "3 MIN READ",
        title: "Style Beyond the Ordinary: Why Restraint Speaks Louder",
        excerpt: "Why AESTYLIA began with three considered silhouettes instead of noisy seasonal excess.",
        coverImage: "assets/images/campaign-lookbook.jpg",
        coverAlt: "AESTYLIA architectural fashion campaign in concrete gallery",
        featuredProductId: "core",
        paragraphs: [
            "Modern streetwear often mistakes volume of graphics for depth of point of view. When everything shouts across the chest in neon gradients and disposable slogans, the garment stops leaving room for the person wearing it.",
            "AESTYLIA started from the opposite question: what happens when everyday streetwear borrows the calm spatial discipline of an architectural monograph? Drop 001 reduces the canvas to obsidian black, studio cream, and washed charcoal—neutrals that frame posture rather than competing with it.",
            "Style beyond the ordinary is not about spectacle. It is about clear proportion, deliberate negative space, and pieces that feel composed whether styled under tailored wool or worn solo."
        ]
    },
    {
        slug: "architecture-of-drop-001",
        index: "ESSAY 02",
        category: "DESIGN NOTES",
        categoryLabel: "Design Notes",
        author: "AESTYLIA Studio Editorial",
        publishedDate: "March 2026",
        readTime: "4 MIN READ",
        title: "The Silhouette Grammar Behind Drop 001",
        excerpt: "Examining collar height, dropped shoulder geometry, and minimal typographic placement across The First Edit.",
        coverImage: "assets/images/studio-oversized-editorial.jpg",
        coverAlt: "Studio Oversized washed charcoal tee silhouette in concrete gallery",
        featuredProductId: "oversized",
        paragraphs: [
            "Every silhouette in Drop 001 occupies a distinct role in a compact three-piece wardrobe. The AE Core Tee establishes the tailored baseline—clean chest placement and structured crew binding that anchors daily layering.",
            "Where Core whispers, the Perspective Tee introduces a framed typographic plane across studio cream. The border lines act as an architectural viewport rather than ornament, creating crisp contrast against darker outerwear.",
            "Finally, Studio Oversized shifts the centre of gravity outward. Extended sleeves and dropped shoulder seams create relaxed drape without losing neckline structure."
        ]
    },
    {
        slug: "woven-identity-monogram",
        index: "ESSAY 03",
        category: "IDENTITY",
        categoryLabel: "Visual Identity",
        author: "AESTYLIA Studio Editorial",
        publishedDate: "March 2026",
        readTime: "3 MIN READ",
        title: "Designing the AE Monogram & Woven Garment Label",
        excerpt: "How a single geometric frame connects digital storefront interfaces to stitched collar labels.",
        coverImage: "assets/images/detail-necklabel.jpg",
        coverAlt: "Macro view of AESTYLIA woven garment collar neck label",
        featuredProductId: "graphic",
        paragraphs: [
            "A clothing label cannot live solely on screens—its mark has to hold up equally cleanly as a 16-pixel browser favicon, a large editorial stamp, and a woven collar tag stitched into combed cotton jersey.",
            "Our framed AE monogram pairs a pitched architectural A with a rectilinear E inside hairline geometry. The proportions stay crisp at small scale while keeping unmistakable authority on chest placements and woven neck tabs.",
            "Every visual touchpoint—from the quick-view modal to the physical neck label—shares the same monochrome contrast between deep black (#11110F) and warm studio cream (#F0EEE8)."
        ]
    },
    {
        slug: "study-heavyweight-fleece-concept",
        index: "ESSAY 04",
        category: "STREETWEAR",
        categoryLabel: "Concept Study",
        author: "AESTYLIA Studio Editorial",
        publishedDate: "March 2026",
        readTime: "2 MIN READ",
        title: "Concept Study: Towards Future Heavyweight Outerwear",
        excerpt: "Inside our unreleased obsidian hoodie silhouette exploration and what guides future capsule releases.",
        coverImage: "assets/images/hoodie-concept.jpg",
        coverAlt: "AESTYLIA Hoodie Concept in matte obsidian black hung in stone studio",
        featuredProductId: "oversized",
        paragraphs: [
            "Before a piece enters production, it begins as a structural study in form, weight, and restraint. Our matte obsidian Hoodie Concept explores double-lined hood volume, boxy torso proportions, and tonal embroidery.",
            "Rather than rushing unreleased prototypes into pre-orders with unverified specs, AESTYLIA shares design studies openly inside our Drops archive while keeping purchasable availability strictly limited to verified edits.",
            "As future capsules mature, confirmed fabric GSM specs, verified garment measurements, and release schedules will be published transparently."
        ]
    },
    {
        slug: "minimal-vs-oversized-proportion",
        index: "ESSAY 05",
        category: "DESIGN NOTES",
        categoryLabel: "Styling Guide",
        author: "AESTYLIA Studio Editorial",
        publishedDate: "March 2026",
        readTime: "3 MIN READ",
        title: "Proportion Study: Relaxed Classic vs. Drop-Shoulder Drape",
        excerpt: "Choosing between the AE Core Tee, Perspective Tee box cut, and Studio Oversized silhouette for daily wear.",
        coverImage: "assets/images/core-tee-editorial.jpg",
        coverAlt: "AE Core Tee obsidian silhouette styled in studio portrait",
        featuredProductId: "core",
        paragraphs: [
            "A single millimetre in shoulder drop changes how a garment interacts with trousers, jackets, and movement. Drop 001 spans three deliberate cuts so you can tune proportion intentionally rather than sizing up blindly.",
            "Reach for the AE Core Tee when you want clean shoulder alignment that layers cleanly under structured overshirts or coats. Choose the Perspective Tee when a crisp boxy cut and architectural chest frame should anchor the outfit solo.",
            "For effortless street volume, the Studio Oversized silhouette lowers the armhole and widens the sleeve opening, pairing naturally with wide-leg denim, pleated wool trousers, or relaxed cargos."
        ]
    },
    {
        slug: "monochrome-palette-layering",
        index: "ESSAY 06",
        category: "STREETWEAR",
        categoryLabel: "Editorial Styling",
        author: "AESTYLIA Studio Editorial",
        publishedDate: "March 2026",
        readTime: "3 MIN READ",
        title: "Styling the Drop 001 Palette: Obsidian, Cream & Charcoal",
        excerpt: "How a strict monochrome spectrum simplifies outfit building without losing visual tension.",
        coverImage: "assets/images/perspective-tee-editorial.jpg",
        coverAlt: "Perspective Tee in studio cream styled against dark charcoal surface",
        featuredProductId: "graphic",
        paragraphs: [
            "When colour noise is stripped back to Obsidian Black (#11110F), Studio Cream (#F0EEE8), and Washed Charcoal (#3A3A37), texture and silhouette immediately take centre stage.",
            "Pair Studio Cream beneath dark matte outerwear to create an instant architectural highlight across the torso, or wear Washed Charcoal monolithically with dark denim for an understated tonal uniform.",
            "Each shade in Drop 001 is calibrated to coexist inside one cohesive wardrobe—meaning every piece combines effortlessly regardless of mood or setting."
        ]
    }
];

