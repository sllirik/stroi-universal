const max = 100_000_000_000
export const isPrice = value => Number.isSafeInteger(value) && value > 0 && value <= max
const roundRatio = (amount, basis) => Number((BigInt(amount) * BigInt(basis) + 5000n) / 10000n)

export function effective(item, now = Date.now()) {
  if (item.price === null || !item.discount || (item.until && item.until <= now)) return item.price
  return roundRatio(item.price, 10000 - item.discount)
}

export function change(item, rule, now = Date.now()) {
  const next = { ...item }
  const { mode, value, until } = rule
  if (mode === 'unknown') return { ...next, price: null, discount: 0, until: null }
  if (mode === 'remove-discount') return { ...next, discount: 0, until: null }
  if (!Number.isSafeInteger(value)) throw new Error('Введи число с точностью до двух знаков.')
  if (mode === 'set') next.price = value
  else {
    if (item.price === null) throw new Error('Сначала задай цену товару без цены.')
    if (mode === 'rub') {
      if (!value || Math.abs(value) > max) throw new Error('Укажи ненулевое изменение в рублях.')
      next.price += value
    } else if (mode === 'percent') {
      if (!value || value <= -10000 || value > 100000) throw new Error('Изменение базы: больше −100% и не больше +1000%.')
      next.price = roundRatio(item.price, 10000 + value)
    } else if (mode === 'discount') {
      if (value <= 0 || value >= 10000) throw new Error('Скидка должна быть больше 0%, но меньше 100%.')
      if (until !== null && (!Number.isSafeInteger(until) || until <= now || until > now + 366 * 86400000)) throw new Error('Укажи дату окончания в пределах ближайшего года.')
      next.discount = value
      next.until = until
    } else throw new Error('Неизвестный тип изменения.')
  }
  if (!isPrice(next.price) || !isPrice(effective(next, now))) throw new Error('Цена должна быть от 1 копейки до 1 млрд рублей.')
  return next
}
