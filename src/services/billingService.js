
import Decimal from "decimal.js";

Decimal.set({
    precision: 20,
    rounding: Decimal.ROUND_HALF_UP
});

const money = (value) =>
    new Decimal(value).toDecimalPlaces(2);

export const calculateBilling = ({
    items,
    discountType = "NONE",
    discountValue = 0,
    taxRate = 0,
    supplyType = "INTRA_STATE"
}) => {
    const subtotal = money(
        items.reduce(
            (sum, item) => sum.plus(item.lineTotal),
            new Decimal(0)
        )
    );

    const discountInput = new Decimal(discountValue);

    let discountAmount = new Decimal(0);

    if (discountType === "PERCENT") {
        if (discountInput.lt(0) || discountInput.gt(100)) {
            throw new Error("Discount percentage must be between 0 and 100");
        }

        discountAmount = money(
            subtotal.mul(discountInput).div(100)
        );
    }

    if (discountType === "FIXED") {
        if (discountInput.lt(0) || discountInput.gt(subtotal)) {
            throw new Error("Invalid fixed discount amount");
        }

        discountAmount = money(discountInput);
    }

    const taxableAmount = money(subtotal.minus(discountAmount));

    const rate = new Decimal(taxRate);

    if (rate.lt(0) || rate.gt(100)) {
        throw new Error("Invalid GST rate");
    }

    const taxAmount = money(
        taxableAmount.mul(rate).div(100)
    );

    let cgstAmount = new Decimal(0);
    let sgstAmount = new Decimal(0);
    let igstAmount = new Decimal(0);

    if (supplyType === "INTRA_STATE") {
        cgstAmount = money(taxAmount.div(2));
        sgstAmount = money(taxAmount.minus(cgstAmount));
    } else {
        igstAmount = taxAmount;
    }

    const grandTotal = money(
        taxableAmount.plus(taxAmount)
    );

    return {
        subtotal: subtotal.toFixed(2),
        discountAmount: discountAmount.toFixed(2),
        taxableAmount: taxableAmount.toFixed(2),
        taxRate: rate.toFixed(2),
        taxAmount: taxAmount.toFixed(2),
        cgstAmount: cgstAmount.toFixed(2),
        sgstAmount: sgstAmount.toFixed(2),
        igstAmount: igstAmount.toFixed(2),
        grandTotal: grandTotal.toFixed(2)
    };
};
