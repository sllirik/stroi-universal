const $ = id => document.getElementById(id)
const node = (tag, text) => Object.assign(document.createElement(tag), { textContent: text ?? '' })
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 })
const price = n => n === null ? 'Уточнить цену' : money.format(n / 100)
const normalize = s => s.toLocaleLowerCase('ru').replaceAll('ё', 'е')
let items = [], revision, selected = new Set(), draft = new Map(), review = null, busy = false
const notice = (message = '', error = false) => { $('notice').textContent = message; $('notice').dataset.error = error }
function loginScreen() {
  $('login').hidden = false; $('workspace').hidden = true; $('logout').hidden = true
  draft.clear(); selected.clear(); review = null
}
async function api(path, payload) {
  const res = await fetch('/api/' + path, payload === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Catalog-Admin': '1' }, body: JSON.stringify(payload),
  })
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && path !== 'login') loginScreen()
    throw Object.assign(new Error(data.error), { status: res.status })
  }
  return data
}
const visible = () => {
  const words = normalize($('search').value.trim()).split(/\s+/).filter(Boolean)
  const category = $('category').value
  return items.filter(item => (!category || category === item.category) &&
    words.every(word => normalize([item.name, item.id, item.article].join(' ')).includes(word)))
}
function controls() {
  $('selection').textContent = 'Отмечено: ' + selected.size
  $('stage-btn').disabled = busy || !selected.size
  $('save').disabled = busy || !review
  $('reset').disabled = busy
  $('reload').disabled = busy
}
function renderItems() {
  const visibleItems = visible()
  $('count').textContent = '(' + visibleItems.length + ' из ' + items.length + ')'
  const rows = visibleItems.map(item => {
    const tr = node('tr'), select = node('td'), cb = node('input')
    cb.type = 'checkbox'; cb.checked = selected.has(item.id)
    cb.setAttribute('aria-label', 'Выбрать: ' + item.name)
    cb.addEventListener('change', () => { if (cb.checked) selected.add(item.id); else selected.delete(item.id); controls() })
    select.append(cb)
    const name = node('td', item.name)
    name.append(node('small', [item.category, item.article || item.id, draft.has(item.id) && 'в черновике'].filter(Boolean).join(' · ')))
    const base = node('td', price(item.price)), actual = node('td', price(item.effective))
    base.className = actual.className = 'money'
    if (item.discount && (!item.until || item.until > Date.now())) {
      actual.append(node('small', '−' + item.discount / 100 + '%' + (item.until ? ' до ' + new Date(item.until).toLocaleString('ru-RU') : '')))
    }
    tr.append(select, name, base, actual)
    return tr
  })
  if (!rows.length) {
    const row = node('tr'), cell = node('td', 'Ничего не найдено'); cell.colSpan = 4; row.append(cell); rows.push(row)
  }
  $('items').replaceChildren(...rows); controls()
}
function renderDraft() {
  $('draft').hidden = !draft.size
  $('draft-count').textContent = '(' + draft.size + ')'
  $('changes').replaceChildren(...(review?.rows ?? []).map(({ next, before, after }) => {
    const tr = node('tr'), old = items.find(i => i.id === next.id), action = node('td')
    const remove = node('button', 'Убрать'); remove.type = 'button'; remove.disabled = busy
    remove.setAttribute('aria-label', 'Убрать из черновика: ' + next.name)
    remove.addEventListener('click', () => run(async () => {
      const proposed = new Map(draft); proposed.delete(next.id)
      await updateDraft(proposed)
    }))
    action.append(remove)
    const discount = next.discount && (!next.until || next.until > Date.now())
      ? next.discount / 100 + '%' + (next.until ? ' до ' + new Date(next.until).toLocaleString('ru-RU') : '') : 'Нет'
    tr.append(node('td',next.name),node('td',price(old.price)+' → '+price(next.price)),
      node('td',price(before)+' → '+price(after)),node('td', discount),action)
    return tr
  }))
  controls()
}
async function run(action) {
  if (busy) return
  busy = true; notice(); controls()
  try { await action() } catch (e) { notice(e.message || 'Не удалось связаться с сервером.', true) }
  finally { busy = false; renderDraft(); controls() }
}
function loadCatalog(data) {
  const category = $('category').value
  items = data.items; revision = data.revision
  const options = ['Все категории', ...new Set(items.map(item => item.category))]
  options.splice(1, options.length - 1, ...options.slice(1).sort((a,b) => a.localeCompare(b,'ru')))
  $('category').replaceChildren(...options.map((name,i) => new Option(name, i ? name : '')))
  if (options.includes(category)) $('category').value = category
  $('login').hidden = true; $('workspace').hidden = false; $('logout').hidden = false
  renderItems()
}
async function updateDraft(proposed) {
  if (proposed.size) {
    try { review = await api('preview', { revision, rules: [...proposed.values()] }) }
    catch (e) { if (e.status === 409) review = null; throw e }
  } else review = null
  draft = proposed; selected.clear(); renderItems(); renderDraft()
}
$('login').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  await api('login', { password: $('password').value })
  $('password').value = ''
  loadCatalog(await api('catalog'))
}) })
$('logout').addEventListener('click', () => run(async () => { await api('logout', {}); loginScreen() }))
$('reload').addEventListener('click', () => run(async () => {
  const data = await api('catalog'); draft.clear(); selected.clear(); review = null; loadCatalog(data)
  notice('Каталог обновлён. Черновик очищен.')
}))
$('search').addEventListener('input', renderItems)
$('category').addEventListener('change', renderItems)
$('select').addEventListener('click', () => { visible().forEach(i => selected.add(i.id)); renderItems() })
$('clear').addEventListener('click', () => { selected.clear(); renderItems() })
function modeHint() {
  const mode = $('mode').value
  $('value-wrap').hidden = ['unknown','remove-discount'].includes(mode)
  $('until-wrap').hidden = mode !== 'discount'
  $('value-label').textContent = ({ rub:'Сколько прибавить или вычесть, ₽', percent:'На сколько процентов изменить базу', set:'Новая базовая цена, ₽', discount:'Размер скидки, %' })[mode] ?? ''
  $('value').placeholder = ({rub:'+2 или -3', percent:'+7 или -5', set:'2400', discount:'10'})[mode] ?? ''
  $('hint').textContent = mode === 'discount' ? 'Скидка заменяет прежнюю и не меняет базовую цену. После окончания вернётся базовая цена.' :
    (mode === 'rub' || mode === 'percent') ? 'Меняется базовая цена. Уже назначенная скидка сохраняется.' : ''
}
$('mode').addEventListener('change', modeHint)
$('stage').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  const mode = $('mode').value
  const raw = $('value').value.trim().replace(',','.').replace('−','-')
  const noValue = ['unknown','remove-discount'].includes(mode)
  if (!noValue && !/^[+-]?\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error('Введи число, например +2 или −3,50.')
  const value = noValue ? null : Math.round(Number(raw)*100)
  const until = mode === 'discount' && $('until').value ? new Date($('until').value).getTime() : null
  const proposed = new Map(draft)
  for (const id of selected) proposed.set(id, { id, mode, value, until })
  await updateDraft(proposed)
  notice('Предпросмотр обновлён. Цены ещё не сохранены.')
}) })
$('reset').addEventListener('click', () => run(async () => { await updateDraft(new Map()); notice('Черновик очищен.') }))
$('save').addEventListener('click', () => run(async () => {
  if (!review) return
  const id = review.id
  review = null
  const data = await api('save', { id })
  draft.clear(); selected.clear(); loadCatalog(data)
  notice('Сохранено позиций: ' + data.count + '. Действующий сайт не изменился.')
}))
modeHint()
try { loadCatalog(await api('catalog')) } catch (e) { loginScreen(); if (e.status !== 401) notice(e.message, true) }
