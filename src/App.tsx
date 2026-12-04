import { createContext, FormEvent, useContext, useEffect, useMemo, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Search, ShoppingBag, Menu, X, ChevronRight, Truck, ShieldCheck, Headphones, SlidersHorizontal, Plus, Minus, Trash2 } from 'lucide-react'
import { categories, categoryById, isPriced, productById, products } from './data/products'
import type { Product } from './data/products'

const plural = new Intl.PluralRules('ru')
const productCount = (n: number) => `${n} ${plural.select(n) === 'one' ? 'товар' : plural.select(n) === 'few' ? 'товара' : 'товаров'}`
const priceText = (product: Product) => product.assortment ? 'Ассортимент' : product.price === null ? 'Уточнить цену' : rub(product.price)
const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е')
const rub = (value: number) => new Intl.NumberFormat('ru-RU').format(value) + ' ₽'

type CartItem = { productId: string; quantity: number }
type CartContextValue = {
  items: CartItem[]
  add: (productId: string) => void
  setQuantity: (productId: string, quantity: number) => void
  remove: (productId: string) => void
  clear: () => void
}
const CartContext = createContext<CartContextValue | null>(null)
function useCart() {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart должен использоваться внутри CartProvider')
  return value
}
function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const stored = localStorage.getItem('stroi-universal-cart')
      const values: unknown = stored ? JSON.parse(stored) : []
      return Array.isArray(values) ? values.filter((item): item is CartItem =>
        !!item && typeof item.productId === 'string' && isPriced(productById.get(item.productId)) &&
        Number.isSafeInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99
      ) : []
    } catch { return [] }
  })
  useEffect(() => { localStorage.setItem('stroi-universal-cart', JSON.stringify(items)) }, [items])
  const add = (productId: string) => setItems(current => {
    if (!isPriced(productById.get(productId))) return current
    const found = current.find(item => item.productId === productId)
    return found ? current.map(item => item.productId === productId ? { ...item, quantity: Math.min(99, item.quantity + 1) } : item) : [...current, { productId, quantity: 1 }]
  })
  const setQuantity = (productId: string, quantity: number) => setItems(current => quantity < 1 ? current.filter(item => item.productId !== productId) : current.map(item => item.productId === productId ? { ...item, quantity: Math.min(99, quantity) } : item))
  const remove = (productId: string) => setItems(current => current.filter(item => item.productId !== productId))
  const clear = () => setItems([])
  return <CartContext.Provider value={{ items, add, setQuantity, remove, clear }}>{children}</CartContext.Provider>
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const { items } = useCart()
  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const navigate = useNavigate()

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(query.trim() ? `/catalog?search=${encodeURIComponent(query.trim())}` : '/catalog')
    setMenuOpen(false)
  }

  return (
    <header className="site-header">
      <div className="topline"><div className="container topline-inner"><span>Товары для строительства, ремонта и дома</span><span>Поможем с выбором и ответим на вопросы</span></div></div>
      <div className="container header-main">
        <Link to="/" className="brand" aria-label="СтройуниВЕРсал — главная">
          <span className="brand-mark"><span className="brand-tree">✳</span><span className="brand-house">⌂</span></span>
          <span className="brand-name">стройуни<span>ВЕР</span>сал</span>
        </Link>
        <form className="header-search" onSubmit={submitSearch}>
          <Search size={19}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Найти товар или категорию" aria-label="Поиск товаров"/>
          <button type="submit" aria-label="Искать"><ArrowRight size={17}/></button>
        </form>
        <a className="contact-link" href="tel:+70000000000">Связаться с нами<small>Уточнить наличие и доставку</small></a>
        <button className="icon-button menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Открыть меню">{menuOpen ? <X/> : <Menu/>}</button>
      </div>
      <nav className={`nav-wrap ${menuOpen ? 'nav-open' : ''}`}><div className="container nav-inner"><Link to="/">Главная</Link><Link to="/catalog">Каталог</Link><Link to="/cart">Корзина</Link><a href="/#advantages">О магазине</a><a href="/#contacts">Контакты</a><span className="nav-spacer"/><Link className="nav-cart" to="/cart"><ShoppingBag size={17}/> Корзина <b>{cartCount}</b></Link></div></nav>
    </header>
  )
}

function ProductMedia({ product }: { product: Product }) {
  const category = categoryById.get(product.category)
  return product.image
    ? <img loading="lazy" src={product.image} alt={product.name}/>
    : <div className="catalog-art" aria-hidden="true"><span>{category?.icon ?? '◈'}</span><small>{category?.name}</small></div>
}

function ProductCard({ product }: { product: Product }) {
  const { items, add, setQuantity } = useCart()
  const quantityInCart = items.find(item => item.productId === product.id)?.quantity ?? 0
  return <article className="product-card">
    <Link to={`/product/${product.id}`} className="product-card-link">
      <div className="product-image"><ProductMedia product={product}/><span className="image-arrow"><ArrowRight size={18}/></span>{quantityInCart > 0 && <span className="card-cart-count"><ShoppingBag size={13}/> В корзине: {quantityInCart}</span>}</div>
      <div className="product-info"><span className="product-category">{categoryById.get(product.category)?.name ?? 'Товары'}</span><h3>{product.name}</h3><strong className={isPriced(product) ? undefined : 'price-on-request'}>{priceText(product)}</strong>{isPriced(product) && <small className="source-price-label">Цена из публикации</small>}</div>
    </Link>
    {isPriced(product) && <div className="card-cart-actions">
      {quantityInCart === 0
        ? <button className="add-cart-button" onClick={() => add(product.id)}><ShoppingBag size={16}/> В корзину</button>
        : <div className="card-quantity-control" aria-label={`Количество в корзине: ${quantityInCart}`}>
            <button aria-label="Уменьшить количество" onClick={() => setQuantity(product.id, quantityInCart - 1)}><Minus size={15}/></button>
            <b>{quantityInCart}</b>
            <button aria-label="Увеличить количество" onClick={() => add(product.id)}><Plus size={15}/></button>
          </div>}
      {quantityInCart > 0 && <Link className="go-cart-button" to="/cart">Перейти в корзину <ArrowRight size={14}/></Link>}
    </div>}
  </article>
}

function Home() {
  const featured = products.filter(p => p.featured)
  return <>
    <section className="hero"><div className="container hero-grid"><div className="hero-copy"><span className="eyebrow"><span/> МАГАЗИН СТРОИТЕЛЬНЫХ ТОВАРОВ</span><h1>Всё для ремонта.<br/><em>Всё для дома.</em></h1><p>Подбираем практичные решения для строительства, ремонта и благоустройства. Поможем найти нужный товар и уточнить наличие.</p><Link className="primary-button" to="/catalog">Перейти в каталог <ArrowRight size={18}/></Link><div className="hero-footnote">СтройуниВЕРсал <span>— надёжные решения каждый день</span></div></div><div className="hero-art"><div className="hero-disc disc-one"/><div className="hero-disc disc-two"/><div className="hero-label">СТРОИТЕЛЬСТВО <b>·</b> РЕМОНТ <b>·</b> ДОМ</div><div className="hero-graphic"><div className="graphic-roof"/><div className="graphic-house"><div className="graphic-window"/><div className="graphic-door"/></div><div className="graphic-base"/></div><div className="hero-stamp">ПОДБОР<br/>ТОВАРОВ<br/><b>БЕЗ ЛИШНЕГО</b></div></div></div></section>
    <section className="benefits" id="advantages"><div className="container benefit-grid"><div><Truck/><span><b>Помощь с доставкой</b><small>Уточняем условия заказа</small></span></div><div><ShieldCheck/><span><b>Понятные характеристики</b><small>Помогаем сравнить товары</small></span></div><div><Headphones/><span><b>Поддержка покупателя</b><small>Ответим на вопросы</small></span></div></div></section>
    <section className="section container" id="catalog"><div className="section-heading"><div><span className="eyebrow">ВЫБИРАЙТЕ ПО КАТЕГОРИИ</span><h2>Каталог товаров</h2></div><Link to="/catalog" className="text-link">Все товары <ArrowRight size={17}/></Link></div><div className="category-grid">{categories.slice(0, 8).map((category, i) => <Link to={`/catalog?category=${category.id}`} className={`category-card category-${i}`} key={category.id}><span className="category-symbol">{category.icon}</span><span><b>{category.name}</b><small>{category.count ? productCount(category.count) : 'Ассортимент'}</small></span><ChevronRight className="category-chevron"/></Link>)}</div></section>
    <section className="section products-section"><div className="container"><div className="section-heading"><div><span className="eyebrow">РЕКОМЕНДУЕМ ПОСМОТРЕТЬ</span><h2>Популярный товар</h2></div><Link to="/catalog" className="text-link">Весь каталог <ArrowRight size={17}/></Link></div><div className="product-grid">{featured.map(product => <ProductCard product={product} key={product.id}/>)}</div></div></section>
    <section className="cta-section"><div className="container cta-inner"><div><span className="eyebrow">НУЖНА ПОМОЩЬ?</span><h2>Не уверены, что выбрать?</h2><p>Расскажите, какая задача перед вами — поможем подобрать подходящий товар.</p></div><a href="#contacts" className="light-button">Задать вопрос <ArrowRight size={18}/></a></div></section>
  </>
}

function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const category = params.get('category') ?? 'all'
  const sort = params.get('sort') ?? 'popular'
  const [resultsLimit, setResultsLimit] = useState(24)
  useEffect(() => { setResultsLimit(24) }, [category, search, sort])

  const filtered = useMemo(() => {
    const words = normalize(search.trim()).split(/\s+/).filter(Boolean)
    const result = products.filter(product => {
      const haystack = normalize(`${product.name} ${product.description} ${categoryById.get(product.category)?.name ?? ''}`)
      const matchesSearch = words.every(word => haystack.includes(word))
      const matchesCategory = category === 'all' || product.category === category
      return matchesSearch && matchesCategory
    })
    if (sort === 'price-asc' || sort === 'price-desc') result.sort((a, b) => {
      if (a.price === null) return b.price === null ? 0 : 1
      if (b.price === null) return -1
      return sort === 'price-asc' ? a.price - b.price : b.price - a.price
    })
    return result
  }, [search, category, sort])
  const numberOfProducts = filtered.filter(product => !product.assortment).length
  const numberOfGroups = filtered.length - numberOfProducts

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (!value || (key === 'category' && value === 'all') || (key === 'sort' && value === 'popular')) next.delete(key)
    else next.set(key, value)
    setParams(next)
  }

  return <main className="container catalog-page">
    <div className="breadcrumbs"><Link to="/">Главная</Link><ChevronRight size={14}/><span>Каталог</span></div>
    <div className="catalog-title"><div><span className="eyebrow">ВЫБЕРИТЕ НУЖНОЕ</span><h1>Каталог товаров</h1><p>Товары из публикаций магазина. Цены и наличие уточняются.</p></div><span className="catalog-count">{productCount(numberOfProducts)}{numberOfGroups > 0 && ` · подборки: ${numberOfGroups}`}</span></div>
    <div className="catalog-toolbar">
      <label className="catalog-search"><Search size={17}/><input value={search} onChange={e => updateParam('search', e.target.value)} placeholder="Поиск по каталогу" aria-label="Поиск по каталогу"/></label>
      <label className="sort-control"><SlidersHorizontal size={17}/><select value={sort} onChange={e => updateParam('sort', e.target.value)} aria-label="Сортировка"><option value="popular">По порядку каталога</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option></select></label>
      <label className="mobile-category"><span>Категория</span><select value={category} aria-label="Категория" onChange={e => updateParam('category', e.target.value)}><option value="all">Все категории</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    </div>
    <div className="catalog-layout">
      <aside className="catalog-sidebar"><b>Категории</b><button className={category === 'all' ? 'active' : ''} onClick={() => updateParam('category', 'all')}>Все товары</button>{categories.map(item => <button key={item.id} className={category === item.id ? 'active' : ''} onClick={() => updateParam('category', item.id)}>{item.name}</button>)}</aside>
      <section className="catalog-results"><div className="product-grid">{filtered.slice(0, resultsLimit).map(product => <ProductCard product={product} key={product.id}/>)}</div>{filtered.length > resultsLimit && <div className="catalog-more"><button className="primary-button" onClick={() => setResultsLimit(n => n + 24)}>Показать ещё</button></div>}{filtered.length === 0 && <div className="catalog-empty"><Search size={28}/><h2>Ничего не найдено</h2><p>В этой категории пока нет опубликованных позиций или поиск не дал результатов.</p><button className="primary-button" onClick={() => { setParams(new URLSearchParams()); }}>Сбросить фильтры</button></div>}</section>
    </div>
    <p className="catalog-disclaimer">Каталог находится в наполнении. Цены, наличие, изображения и характеристики необходимо подтвердить у продавца перед оформлением заказа.</p>
  </main>
}

function ProductPage() {
  const { id } = useParams()
  const product = id ? productById.get(id) : undefined
  const { add } = useCart()
  if (!product) return <main className="container not-found"><h1>Товар не найден</h1><Link to="/catalog">Вернуться в каталог</Link></main>
  return <main className="container product-detail"><div className="breadcrumbs"><Link to="/">Главная</Link><ChevronRight size={14}/><Link to="/catalog">Каталог</Link><ChevronRight size={14}/><span>{product.name}</span></div><div className="detail-grid"><div className="detail-image"><ProductMedia product={product}/></div><div className="detail-copy"><span className="eyebrow">{product.assortment ? "ПОДБОРКА" : "КАРТОЧКА ТОВАРА"}</span><h1>{product.name}</h1><div className="detail-price">{priceText(product)}</div>{isPriced(product) && <small className="source-price-label">Цена из публикации</small>}{product.description && <p>{product.description}</p>}<div className="detail-actions"> {isPriced(product) && <button className="primary-button" onClick={() => add(product.id)}><ShoppingBag size={17}/> Добавить в корзину</button>}{product.sourceUrl && <a className="text-link" href={product.sourceUrl} target="_blank" rel="noreferrer">Сообщество магазина в ВК <ArrowRight size={16}/></a>}<span>Цена и наличие требуют подтверждения продавца</span></div></div></div>{product.specs.length > 0 && <section className="spec-section"><h2>Характеристики</h2><div className="spec-list">{product.specs.map(s => <div key={s.label}><span>{s.label}</span><b>{s.value}</b></div>)}</div></section>}</main>
}


function CartPage() {
  const { items, setQuantity, remove, clear } = useCart()
  const navigate = useNavigate()
  const cartProducts = items.flatMap(item => {
    const product = productById.get(item.productId)
    return isPriced(product) ? [{ ...item, product }] : []
  })
  const total = cartProducts.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const count = cartProducts.reduce((sum, item) => sum + item.quantity, 0)
  if (!cartProducts.length) return <main className="container cart-page"><div className="breadcrumbs"><Link to="/">Главная</Link><ChevronRight size={14}/><span>Корзина</span></div><div className="cart-empty"><ShoppingBag size={42}/><h1>Корзина пока пуста</h1><p>Добавьте товары из каталога — они появятся здесь.</p><Link className="primary-button" to="/catalog">Перейти в каталог <ArrowRight size={17}/></Link></div></main>
  return <main className="container cart-page">
    <div className="breadcrumbs"><Link to="/">Главная</Link><ChevronRight size={14}/><span>Корзина</span></div>
    <div className="cart-heading"><div><span className="eyebrow">ВАШИ ПОКУПКИ</span><h1>Корзина</h1></div><button className="clear-cart" onClick={clear}>Очистить корзину</button></div>
    <div className="cart-layout"><section className="cart-items">{cartProducts.map(({product, quantity}) => <article className="cart-item" key={product.id}>
      <Link to={`/product/${product.id}`} className="cart-item-image"><ProductMedia product={product}/></Link>
      <div className="cart-item-info"><Link to={`/product/${product.id}`}><b>{product.name}</b></Link><span>{rub(product.price)} / шт.</span><div className="quantity-control"><button aria-label="Уменьшить количество" onClick={() => setQuantity(product.id, quantity - 1)}><Minus size={14}/></button><b>{quantity}</b><button aria-label="Увеличить количество" onClick={() => setQuantity(product.id, quantity + 1)}><Plus size={14}/></button></div></div>
      <div className="cart-item-total"><b>{rub(product.price * quantity)}</b><button aria-label="Удалить товар" onClick={() => remove(product.id)}><Trash2 size={17}/></button></div>
    </article>)}</section>
    <aside className="cart-summary"><h2>Ваш заказ</h2><div><span>Товары ({count})</span><b>{rub(total)}</b></div><div className="cart-total"><span>Итого</span><strong>{rub(total)}</strong></div><button className="primary-button checkout-placeholder" onClick={() => navigate('/checkout')}>Перейти к оформлению <ArrowRight size={17}/></button><p>Пока это предварительный расчёт. Наличие, доставка и итоговая стоимость подтверждаются продавцом.</p><Link to="/catalog" className="continue-shopping">Продолжить покупки</Link></aside></div>
  </main>
}


function CheckoutPage() {
  const { items } = useCart()
  const [delivery, setDelivery] = useState<'pickup' | 'delivery'>('pickup')
  const cartProducts = items.flatMap(item => {
    const product = productById.get(item.productId)
    return isPriced(product) ? [{ ...item, product }] : []
  })
  const total = cartProducts.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const count = cartProducts.reduce((sum, item) => sum + item.quantity, 0)

  if (!cartProducts.length) return <main className="container checkout-page"><div className="breadcrumbs"><Link to="/">Главная</Link><ChevronRight size={14}/><Link to="/cart">Корзина</Link><ChevronRight size={14}/><span>Оформление</span></div><div className="cart-empty"><ShoppingBag size={42}/><h1>Сначала добавьте товары</h1><p>В корзине пока нет товаров для оформления.</p><Link className="primary-button" to="/catalog">Перейти в каталог <ArrowRight size={17}/></Link></div></main>

  return <main className="container checkout-page">
    <div className="breadcrumbs"><Link to="/">Главная</Link><ChevronRight size={14}/><Link to="/cart">Корзина</Link><ChevronRight size={14}/><span>Оформление заказа</span></div>
    <div className="checkout-heading"><span className="eyebrow">ПОСЛЕДНИЙ ШАГ ПЕРЕД ЗАКАЗОМ</span><h1>Оформление заказа</h1><p>Укажите контактные данные и предпочтительный способ получения</p></div>
    <div className="checkout-layout">
      <section className="checkout-form-panel">
        <div className="checkout-section">
          <h2><span>1</span> Контактные данные</h2>
          <div className="checkout-fields">
            <label>Ваше имя<input type="text" autoComplete="name" placeholder="Как к вам обращаться" disabled /></label>
            <label>Телефон<input type="tel" autoComplete="tel" placeholder="+7 (___) ___-__-__" disabled /></label>
            <label className="checkout-full">Электронная почта <small>Необязательно</small><input type="email" autoComplete="email" placeholder="name@example.ru" disabled /></label>
          </div>
        </div>
        <div className="checkout-section">
          <h2><span>2</span> Получение заказа</h2>
          <div className="delivery-options">
            <button type="button" className={delivery === 'pickup' ? 'delivery-option selected' : 'delivery-option'} onClick={() => setDelivery('pickup')}><b>Самовывоз</b><small>Адрес и время согласуем с продавцом</small></button>
            <button type="button" className={delivery === 'delivery' ? 'delivery-option selected' : 'delivery-option'} onClick={() => setDelivery('delivery')}><b>Доставка</b><small>Стоимость и сроки уточняются</small></button>
          </div>
          {delivery === 'delivery' && <label className="checkout-address">Адрес доставки<input type="text" placeholder="Город, улица, дом, квартира" disabled /></label>}
        </div>
        <div className="checkout-section">
          <h2><span>3</span> Комментарий к заказу</h2>
          <textarea placeholder="Например, удобное время для звонка" rows={3} disabled />
        </div>
        <div className="checkout-notice"><b>Оформление пока не подключено</b><p>Это предварительный экран. Данные не отправляются и не сохраняются. После настройки сервера добавим отправку заказа, подтверждение наличия и безопасную оплату.</p></div>
      </section>
      <aside className="checkout-summary">
        <h2>Ваш заказ</h2>
        {cartProducts.map(({product, quantity}) => <div className="checkout-summary-item" key={product.id}><span>{product.name} × {quantity}</span><b>{rub(product.price * quantity)}</b></div>)}
        <div className="checkout-summary-total"><span>Товаров: {count}</span><strong>{rub(total)}</strong></div>
        <button className="primary-button checkout-submit" disabled>Заказать — скоро будет доступно</button>
        <Link to="/cart" className="continue-shopping">Вернуться в корзину</Link>
      </aside>
    </div>
  </main>
}

function Footer() {
  return <footer className="footer" id="contacts"><div className="container footer-grid"><div><Link to="/" className="brand footer-brand"><span className="brand-mark"><span className="brand-tree">✳</span><span className="brand-house">⌂</span></span><span className="brand-name">стройуни<span>ВЕР</span>сал</span></Link><p>Строительные и отделочные материалы, товары для дома и ремонта.</p></div><div><b>Покупателям</b><Link to="/catalog">Каталог</Link><a href="/#advantages">О магазине</a></div><div><b>Контакты</b><span>Телефон уточняется</span><span>Режим работы уточняется</span><small>Реквизиты ИП будут добавлены перед запуском</small></div></div><div className="container copyright">© {new Date().getFullYear()} СтройуниВЕРсал. Информация о товарах уточняется.</div></footer>
}

function Storefront() {
  return <><Header/><Routes><Route path="/" element={<Home/>}/><Route path="/catalog" element={<CatalogPage/>}/><Route path="/cart" element={<CartPage/>}/><Route path="/checkout" element={<CheckoutPage/>}/><Route path="/product/:id" element={<ProductPage/>}/><Route path="*" element={<main className="container not-found"><h1>Страница не найдена</h1><Link to="/">На главную</Link></main>}/></Routes><Footer/></>
}
export default function App() {
  return <CartProvider><Storefront/></CartProvider>
}
