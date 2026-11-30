const LOCATION_LANG_KEY = 'gps_location_language'

export function getLocationLanguage() {
  try {
    const val = localStorage.getItem(LOCATION_LANG_KEY)
    return val === 'km' ? 'km' : 'en'
  } catch {
    return 'en'
  }
}

export function setLocationLanguage(lang) {
  try {
    localStorage.setItem(LOCATION_LANG_KEY, lang === 'km' ? 'km' : 'en')
  } catch {
    // ignore storage errors
  }
}

/** Reverse geocode lat/lng to a readable address (OpenStreetMap Nominatim). */
export async function reverseGeocode(latitude, longitude, language) {
  const lang = language === 'km' || language === 'en' ? language : getLocationLanguage()
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    format: 'json',
    zoom: '14',
    addressdetails: '1',
    'accept-language': lang,
  })

  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': lang,
      'User-Agent': 'AttendanceApp/1.0',
    },
  })

  if (!response.ok) throw new Error('Geocode failed')

  const data = await response.json()
  const addr = data.address || {}

  // Build a short label: "Sangkat/District, City" or fallback to display_name
  const district =
    addr.quarter ||
    addr.suburb ||
    addr.neighbourhood ||
    addr.village ||
    addr.town ||
    addr.county ||
    null

  const city = addr.city || addr.state || null

  const parts = [district, city].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : (data.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`)
}
