// Convert a merchant name into a consistent value
export function normalizeMerchantKey(value) {
  if (!value) {
    return null;
  }

  // Normalize the merchant name
  const normalized = String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

  if (!normalized) {
    return null;
  }

  return normalized;
}

export async function getMasterCategory(db, categoryId) {
  return db.get(
    `SELECT id, display_name, kind, budgetable, sort_order, description
     FROM master_categories
     WHERE id = ?`,
    [categoryId]
  );
}

// Determine which master category should be assigned to a transaction imported from Plaid.
export async function categorizePlaidTransaction(db, userId, tx) {
  // Prefer Plaid's merchant name when available.
  let merchantLabel = 'Transaction';

  if (tx.name) {
    merchantLabel = tx.name;
  }

  if (tx.merchant_name) {
    merchantLabel = tx.merchant_name;
  }

  const merchantKey = normalizeMerchantKey(merchantLabel);

  // Check whether the user has created a category rule for this merchant.
  if (merchantKey) {
    const override = await db.get(
      `SELECT mo.category_id, mc.display_name
       FROM merchant_overrides mo
       JOIN master_categories mc ON mc.id = mo.category_id
       WHERE mo.user_id = ? AND mo.merchant_key = ?`,
      [userId, merchantKey]
    );

    if (override) {
      return {
        categoryId: override.category_id,
        categoryName: override.display_name,
        categorySource: 'merchant_override',
        merchantKey,
      };
    }
  }

  let pfc = null;

  if (tx.personal_finance_category) {
    pfc = tx.personal_finance_category;
  }

  // Use the version returned by Plaid when it is available.
  let version = 'v2';

  if (pfc && pfc.version) {
    version = pfc.version;
  }

  // First try to categorize using Plaid's detailed category.
  if (pfc && pfc.detailed) {
    const detailed = await db.get(
      `SELECT pcm.category_id, mc.display_name
       FROM plaid_category_mappings pcm
       JOIN master_categories mc ON mc.id = pcm.category_id
       WHERE pcm.pfc_version = ?
         AND pcm.level = 'detailed'
         AND pcm.plaid_code = ?`,
      [version, pfc.detailed]
    );

    if (detailed) {
      return {
        categoryId: detailed.category_id,
        categoryName: detailed.display_name,
        categorySource: 'plaid_detailed',
        merchantKey,
      };
    }
  }

  // If no detailed mapping was found fall back to Plaid
  if (pfc && pfc.primary) {
    const primary = await db.get(
      `SELECT pcm.category_id, mc.display_name
       FROM plaid_category_mappings pcm
       JOIN master_categories mc ON mc.id = pcm.category_id
       WHERE pcm.pfc_version = ?
         AND pcm.level = 'primary'
         AND pcm.plaid_code = ?`,
      [version, pfc.primary]
    );

    if (primary) {
      return {
        categoryId: primary.category_id,
        categoryName: primary.display_name,
        categorySource: 'plaid_primary',
        merchantKey,
      };
    }
  }

  // If Plaid categories cannot be mapped assign to "Other" category.
  const fallback = await getMasterCategory(db, 'other');

  return {
    categoryId: fallback.id,
    categoryName: fallback.display_name,
    categorySource: 'fallback',
    merchantKey,
  };
}