/**
 * AESTYLIA — Product Catalog & Brand Configuration
 */
window.AESTYLIA_CONFIG = {
    announcement: "AESTYLIA — STYLE BEYOND THE ORDINARY.",
    currency: "₹"
};

window.AESTYLIA_PRODUCTS = [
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
        art: "AE",
        image: "assets/images/product-core.webp",
        secondaryImage: "assets/images/core-tee.svg",
        imageAlt: "AE Core Tee in obsidian black — studio presentation",
        secondaryAlt: "AE Core Tee concept garment flat-lay illustration",
        gallery: [
            {
                src: "assets/images/product-core.webp",
                alt: "AE Core Tee in obsidian black — studio presentation",
                label: "Studio View"
            },
            {
                src: "assets/images/core-tee.svg",
                alt: "AE Core Tee concept garment flat-lay illustration",
                label: "Concept Flat-Lay"
            }
        ],
        colorLabel: "Obsidian Black · Drop 001",
        description: "A clean everyday essential, designed for your own perspective.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 1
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
        art: "A.",
        image: "assets/images/product-perspective.webp",
        secondaryImage: "assets/images/perspective-tee.svg",
        imageAlt: "Perspective Tee in studio cream with architectural line graphic — studio presentation",
        secondaryAlt: "Perspective Tee concept garment flat-lay illustration",
        gallery: [
            {
                src: "assets/images/product-perspective.webp",
                alt: "Perspective Tee in studio cream with architectural line graphic — studio presentation",
                label: "Studio View"
            },
            {
                src: "assets/images/perspective-tee.svg",
                alt: "Perspective Tee concept garment flat-lay illustration",
                label: "Concept Flat-Lay"
            }
        ],
        colorLabel: "Studio Cream · Drop 001",
        description: "A graphic-inspired concept made to stand apart.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 2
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
        art: "AE",
        image: "assets/images/product-oversized.webp",
        secondaryImage: "assets/images/studio-oversized.svg",
        imageAlt: "Studio Oversized tee in washed charcoal — studio presentation",
        secondaryAlt: "Studio Oversized concept garment flat-lay illustration",
        gallery: [
            {
                src: "assets/images/product-oversized.webp",
                alt: "Studio Oversized tee in washed charcoal — studio presentation",
                label: "Studio View"
            },
            {
                src: "assets/images/studio-oversized.svg",
                alt: "Studio Oversized concept garment flat-lay illustration",
                label: "Concept Flat-Lay"
            }
        ],
        colorLabel: "Washed Charcoal · Drop 001",
        description: "An oversized streetwear concept with a minimal identity.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 3
    }
];
