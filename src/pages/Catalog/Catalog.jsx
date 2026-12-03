import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import ImageModal from '../../components/ImageModal/ImageModal'
import PageLoader from '../../components/PageLoader/PageLoader'
import { CATALOG_API_URL } from '../../data/content'
import { formatPrice } from '../../lib/formatPrice'
import './Catalog.css'

// Foto de la tarjeta. Si no hay, o no carga (un navegador antiguo sin WebP, o una URL que
// falla), se muestra el mismo icono que en los artículos sin foto en vez de una imagen rota.
function CardImage({ alt, src }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <span className="catalog-card__placeholder material-symbols-outlined" aria-hidden="true">
        diamond
      </span>
    )
  }
  return <img alt={alt} className="catalog-card__image" onError={() => setFailed(true)} src={src} />
}

// Mantenimiento predeterminado (50x): migración del contenido del bucket de
// Google Cloud a Cloudflare. Mientras sea `true` el catálogo no se pide al
// backend y se muestra el aviso de mantenimiento. Poner en `false` para volver
// a la operación normal.
const CATALOG_MAINTENANCE = false

// Artículos publicados desde el panel de administración. Cada uno trae un solo precio,
// en la moneda que se eligió al crearlo (USD o CUP).
function Catalog() {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState(CATALOG_MAINTENANCE ? 'maintenance' : 'loading') // 'loading' | 'ready' | 'error' | 'maintenance' | 'geo-blocked'
  const [isLoading, setIsLoading] = useState(!CATALOG_MAINTENANCE)
  const [maximizedImage, setMaximizedImage] = useState(null)

  useEffect(() => {
    if (CATALOG_MAINTENANCE) return
    // `cancelled` evita actualizar el estado si la persona sale de la página antes de que
    // llegue la respuesta.
    let cancelled = false
    const catalogController = new AbortController()
    // Si el backend no responde (como ocurre desde Cuba, donde la petición se queda
    // colgada sin error), se aborta para no quedarse en "cargando" indefinidamente.
    const catalogTimeout = setTimeout(() => catalogController.abort(), 15000)

    // Detecta si la visita viene de una IP de Cuba antes de pedir el catálogo.
    // Servicio externo con CORS habilitado que devuelve solo el código de país (ej. "CU").
    // Si la detección falla (bloqueador, sin red, servicio caído), se sigue con la
    // carga normal en vez de bloquear al usuario.
    const detectCubaVisit = async () => {
      const geoController = new AbortController()
      const geoTimeout = setTimeout(() => geoController.abort(), 6000)
      try {
        const response = await fetch('https://ipapi.co/country/', {
          signal: geoController.signal,
          cache: 'no-store',
        })
        if (!response.ok) return false
        const code = (await response.text()).trim().toUpperCase()
        return code === 'CU'
      } catch {
        return false
      } finally {
        clearTimeout(geoTimeout)
      }
    }

    const loadCatalog = async () => {
      const isCubaVisit = await detectCubaVisit()
      if (cancelled) return
      // Condicional de restricción geográfica: solo las IP de Cuba pasan a no autorizado.
      if (isCubaVisit) {
        clearTimeout(catalogTimeout)
        setStatus('geo-blocked')
        setIsLoading(false)
        return
      }

      try {
        // `cache: 'no-store'`: las tarjetas se piden siempre al backend, nunca a una copia
        // guardada por el navegador, para que un artículo recién publicado aparezca al
        // volver a la sección.
        const response = await fetch(CATALOG_API_URL, {
          cache: 'no-store',
          signal: catalogController.signal,
        })
        if (!response.ok) throw new Error('No se pudo obtener el catálogo')
        const data = await response.json()
        if (cancelled) return
        const articleList = Array.isArray(data) ? data : []
        setItems(articleList)
        setStatus('ready')

        // Esperar a que se carguen todas las imágenes de los artículos
        const imageUrls = articleList.map((item) => item.image).filter(Boolean)
        if (imageUrls.length > 0) {
          const imagePromises = imageUrls.map((url) => {
            return new Promise((resolve) => {
              const img = new Image()
              img.src = url
              if (img.complete) {
                resolve()
              } else {
                img.onload = () => resolve()
                img.onerror = () => resolve()
              }
            })
          })
          const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 8000))
          await Promise.race([Promise.all(imagePromises), timeoutPromise])
        }

        if (!cancelled) setIsLoading(false)
      } catch (error) {
        if (cancelled) return
        console.warn('Backend de catálogo no disponible:', error.message)
        setStatus('error')
        setIsLoading(false)
      } finally {
        clearTimeout(catalogTimeout)
      }
    }

    loadCatalog()

    return () => {
      cancelled = true
      clearTimeout(catalogTimeout)
      catalogController.abort()
    }
  }, [])

  // Estado de mantenimiento (50x), con el mismo diseño centrado del 404.
  if (status === 'maintenance') {
    return (
      <section className="catalog catalog--maintenance">
        <div className="catalog__maintenance">
          <span className="catalog__kicker">Error 503</span>
          <h1 className="catalog__title">Estamos en mantenimiento</h1>
          <p className="catalog__note">
            Los artículos estarán nuevamente disponibles muy pronto. Vuelva más tarde.
          </p>
          <Link to="/" className="catalog__cta">
            Volver al inicio
          </Link>
        </div>
      </section>
    )
  }

  // Restricción geográfica (403): solo se muestra cuando se detecta una IP de Cuba.
  // Usa la misma interfaz centrada del 503/404 para mantener la coherencia visual.
  if (status === 'geo-blocked') {
    return (
      <section className="catalog catalog--maintenance">
        <div className="catalog__maintenance">
          <span className="catalog__kicker">Error 403</span>
          <h1 className="catalog__title">UTILIZE un <strong className="catalog__highlight">VPN</strong></h1>
          <p className="catalog__note">
            Debido a restricciones geográficas, por el momento el acceso a esta sección no está
            disponible en Cuba. Le recomendamos{' '}
            <strong className="catalog__highlight">ACCEDER CON VPN</strong> para poder ver nuestro
            catálogo. Estamos trabajando en solucionar este inconveniente lo antes posible. Disculpe
            las molestias.
          </p>
          <Link to="/" className="catalog__cta">
            Volver al inicio
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="catalog">
      <PageLoader isLoading={isLoading} />

      <div className="catalog__inner">
        <div>
          <span className="catalog__kicker">Disponibles ahora</span>
          <h1 className="catalog__title">Catálogo</h1>
        </div>
        {status === 'error' && (
          <p className="catalog__empty">No pudimos cargar el catálogo. Inténtalo de nuevo en unos minutos.</p>
        )}
        {status === 'ready' && items.length === 0 && (
          <p className="catalog__empty">No hay artículos disponibles en este momento.</p>
        )}

        {status === 'ready' && items.length > 0 && (
          <ul className="catalog__grid">
            {items.map((item) => (
              <li key={item.id ?? item._id} className="catalog-card">
                <div
                  className="catalog-card__media"
                  onClick={() =>
                    item.image &&
                    setMaximizedImage({
                      src: item.image,
                      alt: item.name,
                      title: item.name,
                      subtitle: `${item.currency} ${formatPrice(item.price, item.currency)}`,
                    })
                  }
                  role={item.image ? 'button' : undefined}
                  tabIndex={item.image ? 0 : undefined}
                  onKeyDown={(e) =>
                    item.image &&
                    (e.key === 'Enter' || e.key === ' ') &&
                    setMaximizedImage({
                      src: item.image,
                      alt: item.name,
                      title: item.name,
                      subtitle: `${item.currency} ${formatPrice(item.price, item.currency)}`,
                    })
                  }
                  title={item.image ? 'Toca para maximizar la imagen' : undefined}
                  aria-label={item.image ? `Maximizar imagen de ${item.name}` : undefined}
                >
                  <CardImage alt={item.name} src={item.image} />
                  {item.image && (
                    <span className="catalog-card__zoom-badge" aria-hidden="true">
                      <span className="material-symbols-outlined">zoom_in</span>
                    </span>
                  )}
                </div>
                <div className="catalog-card__body">
                  <h3 className="catalog-card__name">{item.name}</h3>
                  {item.description && <p className="catalog-card__description">{item.description}</p>}
                  <dl className="catalog-card__prices">
                    <div>
                      <dt className="catalog-card__currency">{item.currency}</dt>
                      <dd className="catalog-card__price">{formatPrice(item.price, item.currency)}</dd>
                    </div>
                  </dl>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ImageModal
        isOpen={Boolean(maximizedImage)}
        onClose={() => setMaximizedImage(null)}
        image={maximizedImage}
      />
    </section>
  )
}

export default Catalog
