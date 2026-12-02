import React from "react";
import {
    Beef,
    CakeSlice,
    ChefHat,
    Coffee,
    CupSoda,
    Fish,
    Flame,
    Salad,
    Sandwich,
    Soup,
    Utensils,
    UtensilsCrossed,
} from "lucide-react";

export default function CategoryIcon({ categoria, size = 20, strokeWidth = 1.9 }) {
    const lower = (categoria || "").toLowerCase();
    const props = { size, strokeWidth, "aria-hidden": true };

    if (lower === "todas") return <UtensilsCrossed {...props} />;
    if (lower.includes("pollo") || lower.includes("brasa")) return <Flame {...props} />;
    if (lower.includes("bebida") || lower.includes("jugo") || lower.includes("chicha")) {
        return <CupSoda {...props} />;
    }
    if (lower.includes("cafe") || lower.includes("café")) return <Coffee {...props} />;
    if (lower.includes("postre") || lower.includes("dulce")) return <CakeSlice {...props} />;
    if (lower.includes("ensalada") || lower.includes("vegano")) return <Salad {...props} />;
    if (lower.includes("carne") || lower.includes("parrilla") || lower.includes("lomo")) {
        return <Beef {...props} />;
    }
    if (lower.includes("hamburg") || lower.includes("burger") || lower.includes("desayuno")) {
        return <Sandwich {...props} />;
    }
    if (lower.includes("pescado") || lower.includes("ceviche") || lower.includes("mar")) {
        return <Fish {...props} />;
    }
    if (lower.includes("sopa") || lower.includes("caldo") || lower.includes("pasta")) {
        return <Soup {...props} />;
    }
    if (lower.includes("especial")) return <ChefHat {...props} />;

    return <Utensils {...props} />;
}
