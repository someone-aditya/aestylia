/**
 * AESTYLIA — Product Catalog & Brand Configuration
 * Replace `image` paths with real product photography (.jpg/.webp) when available.
 */
window.AESTYLIA_CONFIG = {
    announcement: "DROP 001 — THE FIRST EDIT · CONCEPT PREVIEW",
    currency: "₹"
};

window.AESTYLIA_PRODUCTS = [
    {
        id: "core",
        index: "01",
        name: "AE CORE TEE",
        price: 799,
        category: "essentials",
        categoryLabel: "ESSENTIALS",
        collectionLabel: "MINIMAL COLLECTION",
        drop: "DROP 001",
        art: "AE",
        image: "assets/images/product-core.webp",
        imageAlt: "AE Core Tee design concept in obsidian black",
        colorLabel: "Obsidian Black · Design Concept",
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
        categoryLabel: "GRAPHIC COLLECTION",
        collectionLabel: "GRAPHIC COLLECTION",
        drop: "DROP 001",
        art: "A.",
        image: "assets/images/product-perspective.webp",
        imageAlt: "Perspective Tee design concept in studio cream",
        colorLabel: "Studio Cream · Design Concept",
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
        categoryLabel: "STREETWEAR",
        collectionLabel: "STREETWEAR COLLECTION",
        drop: "DROP 001",
        art: "AE",
        image: "assets/images/product-oversized.webp",
        imageAlt: "Studio Oversized tee design concept in washed charcoal",
        colorLabel: "Washed Charcoal · Design Concept",
        description: "An oversized streetwear concept with a minimal identity.",
        sizes: ["S", "M", "L", "XL"],
        featuredOrder: 3
    }
];
