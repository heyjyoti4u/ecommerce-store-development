export const productCategories = ['Clothing', 'Bags', 'Accessories'] as const

export const categoryCopy: Record<(typeof productCategories)[number], { title: string; heading: string; description: string }> = {
  Clothing: { title: 'Clothing — dresses, shirts, knits and trousers | ORO', heading: 'Clothing.', description: 'Shop ORO everyday clothing: easy dresses, shirts, knits and trousers, priced in Indian rupees.' },
  Bags: { title: 'Bags — everyday carryalls and totes | ORO', heading: 'Bags.', description: 'Shop ORO carryalls and totes made for everyday, priced in Indian rupees.' },
  Accessories: { title: 'Accessories — jewellery and little extras | ORO', heading: 'Accessories.', description: 'Shop ORO jewellery and everyday accessories, priced in Indian rupees.' },
}

export const findCategory = (value?: string) => productCategories.find((name) => name === value)
