import { useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

import ReviewsPanel from './ReviewsPanel';
import type { CampusCenter, MapPlace } from '../data/mappingData';
import type { AppUser } from '../types/user';
import './Map.css';

// Default Leaflet pin, used for the campus-center marker.
const CAMPUS_CENTER_ICON = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const DEFAULT_CAMPUS_CENTER: CampusCenter = {
  name: 'UNC Charlotte Main Campus',
  lat: 35.3071,
  lng: -80.7352,
};

const METERS_PER_MILE = 1609.34;
const MIN_MILES = 1;
const MAX_MILES = 13;

function makeIcon(place: MapPlace, selected: boolean) {
  let color = '#2563eb';

  if (place.category === 'hub') {
    color = '#7c3aed'; // Purple badge for food plazas/hubs
  } else if (place.category === 'food') {
    color = '#d97706'; // Amber for standalone food
  } else if (place.tier === 'Gold Standard') {
    color = '#ca8a04'; // Gold accent
  } else if (place.tier === 'Green Standard') {
    color = '#15803d'; // Green accent
  }

  const size = selected ? 38 : 30;
  const el = document.createElement('div');
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.borderRadius = '50%';
  el.style.background = color;
  el.style.border = `2px solid ${selected ? '#000' : '#fff'}`;
  el.style.boxShadow = '0 2px 6px rgba(0,0,0,.45)';

  return L.divIcon({
    className: '',
    html: el,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function MapController({
  center,
  radiusMiles,
  selectedSpot,
}: {
  center: CampusCenter;
  radiusMiles: number;
  selectedSpot: MapPlace | null;
}) {
  const map = useMap();

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ debounceMoveend: true });
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    // Fits strictly within the boundary circle to avoid out-of-bounds pins
    const bounds = L.latLng(center.lat, center.lng).toBounds(
      radiusMiles * METERS_PER_MILE * 2
    );
    map.fitBounds(bounds, { animate: true, padding: [20, 20] });
  }, [center.lat, center.lng, radiusMiles, map]);

  useEffect(() => {
    if (selectedSpot) {
      map.flyTo([selectedSpot.lat, selectedSpot.lng], Math.max(map.getZoom(), 15), {
        duration: 0.5,
      });
    }
  }, [selectedSpot, map]);

  return null;
}

const TIER_DESCRIPTIONS: Record<string, string> = {
  'Gold Standard': 'UNCC Gold Standard partner — meets top campus benchmarks for safety, management responsiveness, and student amenities.',
  'Green Standard': 'UNCC Green Standard partner — verified off-campus community meeting core campus safety and quality standards.',
  Standard: 'Standard off-campus option — not formally part of the UNCC partner tier program; verify lease terms directly.',
};

/** Short description of a place: housing has a summary, food hubs a description. */
function placeBlurb(place: MapPlace): string | undefined {
  if (place.category === 'housing') return place.summary;
  if (place.category === 'hub') return place.description;
  return undefined;
}

function DetailRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="map-detail-row">
      <span className="map-detail-label">{label}: </span>
      <span className="map-detail-value">{value}</span>
    </div>
  );
}

type PlaceFilter = 'all' | 'gold' | 'green' | 'housing' | 'food';

export interface HousingMapProps {
  onNavigateBack?: () => void;
  currentUser?: AppUser | null;
  isSeekingRoommate?: boolean;
  onNavigateToCatalog?: () => void;
  onNavigateToRoommates?: () => void;
  onNavigateToForum?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToSignIn?: () => void;
  onLogout?: () => void;
}

export default function HousingMap({
  onNavigateBack,
  currentUser,
  isSeekingRoommate,
  onNavigateToCatalog,
  onNavigateToRoommates,
  onNavigateToForum,
  onNavigateToProfile,
  onNavigateToSignIn,
  onLogout,
}: HousingMapProps) {
  const [radiusMiles, setRadiusMiles] = useState(5);
  const [filterType, setFilterType] = useState<PlaceFilter>('all');
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [allPlaces, setAllPlaces] = useState<MapPlace[]>([]);
  const [campusCenter, setCampusCenter] = useState(DEFAULT_CAMPUS_CENTER);
  const [mapLoadError, setMapLoadError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/map-tacks')
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(payload.error || 'Failed to load map locations.');
        }
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (data?.center && typeof data.center.lat === 'number' && typeof data.center.lng === 'number') {
          setCampusCenter(data.center);
        }
        setAllPlaces(Array.isArray(data?.places) ? data.places : []);
        setMapLoadError('');
      })
      .catch((err) => {
        if (active) setMapLoadError(err.message || 'Failed to load map locations.');
      });
    return () => {
      active = false;
    };
  }, []);

  const places = useMemo(() => {
    const inRadius = allPlaces.filter((p) => p.distanceMiles <= radiusMiles);
    let filtered = inRadius;
    if (filterType === 'gold') {
      filtered = inRadius.filter((p) => p.category === 'housing' && p.tier === 'Gold Standard');
    } else if (filterType === 'green') {
      filtered = inRadius.filter((p) => p.category === 'housing' && p.tier === 'Green Standard');
    } else if (filterType === 'housing') {
      filtered = inRadius.filter((p) => p.category === 'housing');
    } else if (filterType === 'food') {
      filtered = inRadius.filter((p) => p.category === 'hub' || p.category === 'food');
    }
    return [...filtered].sort((a, b) => a.distanceMiles - b.distanceMiles);
  }, [allPlaces, filterType, radiusMiles]);
  const selectedSpot = useMemo(
    () => places.find((place) => place.id === selectedSpotId) ?? null,
    [places, selectedSpotId]
  );

  // Aggregate badge counts across the active radius
  const counts = useMemo(() => {
    const inRadius = allPlaces.filter((p) => p.distanceMiles <= radiusMiles);
    return {
      all: inRadius.length,
      gold: inRadius.filter((p) => p.category === 'housing' && p.tier === 'Gold Standard').length,
      green: inRadius.filter((p) => p.category === 'housing' && p.tier === 'Green Standard').length,
      housing: inRadius.filter((p) => p.category === 'housing').length,
      food: inRadius.filter((p) => p.category === 'hub' || p.category === 'food').length,
    };
  }, [allPlaces, radiusMiles]);

  const milesLabel = (n: number) => `${n} ${n === 1 ? 'mile' : 'miles'}`;

  return (
    <div className="map-page">
      <header className="map-header">
        <div className="map-header-left">
          <button
            type="button"
            className="map-header-brand"
            onClick={onNavigateBack}
            title="Go to UniVerse Home"
          >
            UniVerse
          </button>
          <button type="button" className="map-back-btn" onClick={onNavigateBack}>
            &larr; Back to Home
          </button>
        </div>

        <nav className="map-header-nav" aria-label="Map Navigation">
          {onNavigateToCatalog && (
            <button type="button" className="map-nav-link" onClick={onNavigateToCatalog}>
              Course Catalog
            </button>
          )}
          <button type="button" className="map-nav-link active" aria-current="page">
            Housing Map
          </button>
          {isSeekingRoommate !== false && onNavigateToRoommates && (
            <button type="button" className="map-nav-link" onClick={onNavigateToRoommates}>
              Roommate Finder
            </button>
          )}
          {onNavigateToForum && (
            <button type="button" className="map-nav-link" onClick={onNavigateToForum}>
              Forum
            </button>
          )}
          {currentUser ? (
            <div className="map-header-account">
              {onNavigateToProfile && (
                <button
                  type="button"
                  className="map-header-profile-btn"
                  onClick={onNavigateToProfile}
                >
                  {currentUser.fullName || currentUser.email || 'Profile'}
                </button>
              )}
              {onLogout && (
                <button type="button" className="map-back-btn" onClick={onLogout}>
                  Sign Out
                </button>
              )}
            </div>
          ) : (
            onNavigateToSignIn && (
              <button type="button" className="map-header-profile-btn" onClick={onNavigateToSignIn}>
                Sign In
              </button>
            )
          )}
        </nav>
      </header>

      <section className="map-banner">
        <div className="map-banner-inner">
          <span className="map-badge-institution">UNC Charlotte Housing &amp; Dining</span>
          <h1 data-page-title tabIndex={-1}>UniVerse Campus, Housing &amp; Food Explorer</h1>
          <p>Curated off-campus living and dining hubs within {milesLabel(radiusMiles)} of UNC Charlotte.</p>
        </div>
      </section>

      <main className="map-content">
        {/* Control Bar */}
        <section className="map-controls" aria-label="Map Filters">
          <label htmlFor="radius" className="map-radius-label">
            Radius: <strong>{milesLabel(radiusMiles)}</strong>
          </label>
          <input
            id="radius"
            type="range"
            className="map-radius-slider"
            min={MIN_MILES}
            max={MAX_MILES}
            value={radiusMiles}
            onChange={(e) => {
              setRadiusMiles(Number(e.target.value));
              setSelectedSpotId(null);
            }}
          />

          <div className="map-filter-group">
            {[
              { id: 'all' as PlaceFilter, label: `All (${counts.all})` },
              { id: 'gold' as PlaceFilter, label: `Gold Standard (${counts.gold})` },
              { id: 'green' as PlaceFilter, label: `Green Standard (${counts.green})` },
              { id: 'housing' as PlaceFilter, label: `All Housing (${counts.housing})` },
              { id: 'food' as PlaceFilter, label: `Dining & Hubs (${counts.food})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`map-filter-btn ${filterType === tab.id ? 'active' : ''}`}
                aria-pressed={filterType === tab.id}
                onClick={() => {
                  setFilterType(tab.id);
                  setSelectedSpotId(null);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span role="status" aria-live="polite" aria-atomic="true" className="map-location-count">
            {places.length} locations visible
          </span>
        </section>

        {mapLoadError && (
          <p role="alert" className="map-notice map-notice-error">
            {mapLoadError}
          </p>
        )}

        {/* Map & Inspector Layout */}
        <div className="map-layout">
          <div className="map-canvas">
          <MapContainer
            center={[campusCenter.lat, campusCenter.lng]}
            zoom={13}
            scrollWheelZoom
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
            <MapController center={campusCenter} radiusMiles={radiusMiles} selectedSpot={selectedSpot} />

            <Circle
              center={[campusCenter.lat, campusCenter.lng]}
              radius={radiusMiles * METERS_PER_MILE}
              pathOptions={{ color: '#005035', fillColor: '#005035', fillOpacity: 0.05 }}
            />

            <Marker position={[campusCenter.lat, campusCenter.lng]} icon={CAMPUS_CENTER_ICON}>
              <Popup>{campusCenter.name}</Popup>
            </Marker>

            {places.map((place) => (
              <Marker
                key={place.id}
                position={[place.lat, place.lng]}
                icon={makeIcon(place, selectedSpot?.id === place.id)}
                eventHandlers={{ click: () => setSelectedSpotId(place.id) }}
              >
                <Popup>
                  <strong>{place.name}</strong>
                  <br />
                  <span>
                    {place.category === 'hub'
                      ? 'Dining Plaza / Hub'
                      : (place.category === 'housing' && place.tier) || 'Food & Dining'}
                  </span>
                  <br />
                  <small>{place.distanceMiles.toFixed(2)} mi from campus</small>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

          {/* Spot Details Panel */}
          <aside className="map-inspector">
            <h2 className="map-inspector-title">Spot Inspector</h2>

            {selectedSpot ? (
              <div className="map-spot-detail">
                <h3 className="map-spot-name">{selectedSpot.name}</h3>

                {selectedSpot.category === 'housing' && (
                  <div className="map-badge-row">
                    <span
                      className={`map-pill ${
                        selectedSpot.tier === 'Gold Standard'
                          ? 'map-pill--gold'
                          : selectedSpot.tier === 'Green Standard'
                          ? 'map-pill--green'
                          : 'map-pill--standard'
                      }`}
                    >
                      UNCC {selectedSpot.tier}
                    </span>
                    <span
                      className={`map-pill ${
                        selectedSpot.walkable ? 'map-pill--walkable' : 'map-pill--transit'
                      }`}
                    >
                      {selectedSpot.walkable ? 'Walkable to Class' : 'Transit / Drive'}
                    </span>
                    {selectedSpot.propertyType && (
                      <span className="map-pill map-pill--type">
                        {selectedSpot.propertyType}
                      </span>
                    )}
                  </div>
                )}

                {selectedSpot.category === 'hub' && (
                  <div className="map-badge-row">
                    <span className="map-pill map-pill--hub">
                      Commercial Food Hub ({selectedSpot.tenants.length} Spots)
                    </span>
                  </div>
                )}

                {selectedSpot.category === 'food' && (
                  <div className="map-badge-row">
                    <span className="map-pill map-pill--food">Dining &amp; Takeout</span>
                    {selectedSpot.price && (
                      <span className="map-pill map-pill--transit">
                        Price: {selectedSpot.price}
                      </span>
                    )}
                  </div>
                )}

                {placeBlurb(selectedSpot) && (
                  <p className="map-blurb">{placeBlurb(selectedSpot)}</p>
                )}

                <div className="map-detail-box">
                  <DetailRow
                    label="Distance"
                    value={`${selectedSpot.distanceMiles.toFixed(2)} miles from UNC Charlotte`}
                  />
                  {selectedSpot.category === 'housing' && (
                    <>
                      <DetailRow label="Commute" value={selectedSpot.commuteInfo} />
                      <DetailRow label="Floor Plans" value={selectedSpot.floorPlans} />
                      <DetailRow label="Est. Rent" value={selectedSpot.estimatedRent} />
                      <DetailRow label="Lease Type" value={selectedSpot.leaseType} />
                    </>
                  )}
                  {selectedSpot.category === 'food' && (
                    <DetailRow label="Cuisine" value={selectedSpot.cuisine} />
                  )}
                  <DetailRow label="Address" value={selectedSpot.address} />
                </div>

                {selectedSpot.category === 'housing' && selectedSpot.amenities?.length > 0 && (
                  <div className="map-amenities-section">
                    <h4 className="map-subheading">Key Amenities &amp; Highlights</h4>
                    <div className="map-amenities-list">
                      {selectedSpot.amenities.map((amenity) => (
                        <span key={amenity} className="map-amenity-tag">
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedSpot.category === 'housing' && TIER_DESCRIPTIONS[selectedSpot.tier] && (
                  <p className="map-tier-note">{TIER_DESCRIPTIONS[selectedSpot.tier]}</p>
                )}

                {/* Renders multi-tenant list for food plazas */}
                {selectedSpot.category === 'hub' && selectedSpot.tenants && (
                  <div className="map-tenants-section">
                    <h4 className="map-subheading">Eateries &amp; Shops Inside:</h4>
                    <ul className="map-tenants-list">
                      {selectedSpot.tenants.map((tenant, idx) => (
                        <li key={idx} className="map-tenant-item">
                          <strong>{tenant.name}</strong>
                          {tenant.price && (
                            <span className="map-tenant-price">{tenant.price}</span>
                          )}
                          <br />
                          <span className="map-tenant-cuisine">{tenant.cuisine}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <ReviewsPanel
                  key={selectedSpot.id}
                  placeId={selectedSpot.id}
                  placeName={selectedSpot.name}
                  currentUser={currentUser}
                  onNavigateToSignIn={onNavigateToSignIn}
                />
              </div>
            ) : (
              <p className="map-empty-prompt">
                Click any tack pin on the map or pick from the list below.
              </p>
            )}

            <h4 className="map-list-heading">Locations in View ({places.length})</h4>
            <ul className="map-places-list">
              {places.map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    className={`map-location-btn ${selectedSpot?.id === place.id ? 'active' : ''}`}
                    onClick={() => setSelectedSpotId(place.id)}
                  >
                    <strong>{place.name}</strong>
                    <span className="map-location-distance">
                      {place.distanceMiles.toFixed(2)} mi
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
