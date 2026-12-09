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
    <div style={{ marginBottom: '6px', fontSize: '0.85rem', lineHeight: 1.4 }}>
      <span style={{ fontWeight: 600, color: '#1f2937' }}>{label}: </span>
      <span style={{ color: '#374151' }}>{value}</span>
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
    <main className="map-page">
      <header style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <button
            type="button"
            onClick={onNavigateBack}
            style={{ cursor: 'pointer' }}
          >
            &larr; Back to Home
          </button>
          <nav aria-label="Map Navigation" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            {onNavigateToCatalog && (
              <button type="button" onClick={onNavigateToCatalog}>
                Course Catalog
              </button>
            )}
            <button type="button" aria-current="page" style={{ background: '#005035', color: '#fff', borderColor: '#005035' }}>
              Housing Map
            </button>
            {isSeekingRoommate !== false && onNavigateToRoommates && (
              <button type="button" onClick={onNavigateToRoommates}>
                Roommate Finder
              </button>
            )}
            {onNavigateToForum && (
              <button type="button" onClick={onNavigateToForum}>
                Forum
              </button>
            )}
            {currentUser ? (
              <>
                {onNavigateToProfile && (
                  <button type="button" onClick={onNavigateToProfile}>
                    {currentUser.fullName || currentUser.email || 'Profile'}
                  </button>
                )}
                {onLogout && (
                  <button type="button" onClick={onLogout}>
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              onNavigateToSignIn && (
                <button type="button" onClick={onNavigateToSignIn}>
                  Sign In
                </button>
              )
            )}
          </nav>
        </div>
        <h1 data-page-title tabIndex={-1}>UniVerse Campus, Housing &amp; Food Explorer</h1>
        <p>Curated off-campus living and dining hubs within {milesLabel(radiusMiles)} of UNC Charlotte.</p>
      </header>

      {/* Control Bar */}
      <section
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          background: '#0b3d2e',
          color: '#fff',
          padding: '12px 18px',
          borderRadius: '8px',
          marginBottom: '16px',
        }}
      >
        <label htmlFor="radius">
          Radius: <strong>{milesLabel(radiusMiles)}</strong>
        </label>
        <input
          id="radius"
          type="range"
          min={MIN_MILES}
          max={MAX_MILES}
          value={radiusMiles}
          onChange={(e) => {
            setRadiusMiles(Number(e.target.value));
            setSelectedSpotId(null);
          }}
          style={{ cursor: 'pointer' }}
        />

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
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
              aria-pressed={filterType === tab.id}
              onClick={() => {
                setFilterType(tab.id);
                setSelectedSpotId(null);
              }}
              style={{
                padding: '5px 12px',
                borderRadius: '4px',
                border: 'none',
                background: filterType === tab.id ? '#d4af37' : '#fff',
                color: '#000',
                fontWeight: filterType === tab.id ? 'bold' : 'normal',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" style={{ marginLeft: 'auto', fontSize: '0.9rem' }}>
          {places.length} locations visible
        </span>
      </section>

      {mapLoadError && (
        <p role="alert" style={{ color: '#b91c1c', margin: '0 0 12px', fontSize: '0.9rem' }}>
          {mapLoadError}
        </p>
      )}

      {/* Map & Inspector Layout */}
      <div className="map-layout">
        <div
          className="map-canvas"
          style={{
            position: 'relative',
            borderRadius: '8px',
            overflow: 'hidden',
            border: '1px solid #ccc',
          }}
        >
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
              pathOptions={{ color: '#0b3d2e', fillColor: '#0b3d2e', fillOpacity: 0.05 }}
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
        <aside
          className="map-inspector"
          style={{
            border: '1px solid #ddd',
            borderRadius: '8px',
            padding: '16px',
            background: '#fafafa',
            overflowY: 'auto',
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: '1.25rem' }}>Spot Inspector</h2>

          {selectedSpot ? (
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ margin: '4px 0 8px', fontSize: '1.15rem', color: '#0b3d2e' }}>
                {selectedSpot.name}
              </h3>

              {selectedSpot.category === 'housing' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '0 0 10px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      color: selectedSpot.tier === 'Gold Standard' ? '#1a1a1a' : '#fff',
                      background:
                        selectedSpot.tier === 'Gold Standard'
                          ? '#ca8a04'
                          : selectedSpot.tier === 'Green Standard'
                          ? '#15803d'
                          : '#2563eb',
                    }}
                  >
                    UNCC {selectedSpot.tier}
                  </span>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      color: selectedSpot.walkable ? '#0b3d2e' : '#4b5563',
                      background: selectedSpot.walkable ? '#e0ece4' : '#e5e7eb',
                    }}
                  >
                    {selectedSpot.walkable ? 'Walkable to Class' : 'Transit / Drive'}
                  </span>
                  {selectedSpot.propertyType && (
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: '#1e3a8a',
                        background: '#dbeafe',
                      }}
                    >
                      {selectedSpot.propertyType}
                    </span>
                  )}
                </div>
              )}

              {selectedSpot.category === 'hub' && (
                <div style={{ margin: '0 0 10px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      color: '#fff',
                      background: '#7c3aed',
                    }}
                  >
                    Commercial Food Hub ({selectedSpot.tenants.length} Spots)
                  </span>
                </div>
              )}

              {selectedSpot.category === 'food' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '0 0 10px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                      color: '#1a1a1a',
                      background: '#d97706',
                    }}
                  >
                    Dining &amp; Takeout
                  </span>
                  {selectedSpot.price && (
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: '#374151',
                        background: '#e5e7eb',
                      }}
                    >
                      Price: {selectedSpot.price}
                    </span>
                  )}
                </div>
              )}

              {placeBlurb(selectedSpot) && (
                <p
                  style={{
                    margin: '0 0 12px',
                    padding: '10px',
                    background: '#fff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '6px',
                    fontSize: '0.86rem',
                    lineHeight: 1.5,
                    color: '#374151',
                  }}
                >
                  {placeBlurb(selectedSpot)}
                </p>
              )}

              <div
                style={{
                  background: '#fff',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  padding: '10px 12px',
                  marginBottom: '12px',
                }}
              >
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
                <div style={{ marginBottom: '12px' }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: '0.88rem', color: '#111827' }}>
                    Key Amenities &amp; Highlights
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {selectedSpot.amenities.map((amenity) => (
                      <span
                        key={amenity}
                        style={{
                          fontSize: '0.76rem',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: '#f3f4f6',
                          border: '1px solid #d1d5db',
                          color: '#374151',
                        }}
                      >
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedSpot.category === 'housing' && TIER_DESCRIPTIONS[selectedSpot.tier] && (
                <p
                  style={{
                    margin: '0 0 12px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    fontSize: '0.78rem',
                    lineHeight: 1.4,
                    color: '#166534',
                  }}
                >
                  {TIER_DESCRIPTIONS[selectedSpot.tier]}
                </p>
              )}

              {/* Renders multi-tenant list for food plazas */}
              {selectedSpot.category === 'hub' && selectedSpot.tenants && (
                <div style={{ marginTop: '12px' }}>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '0.95rem' }}>Eateries &amp; Shops Inside:</h4>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {selectedSpot.tenants.map((tenant, idx) => (
                      <li
                        key={idx}
                        style={{
                          padding: '6px 8px',
                          marginBottom: '4px',
                          background: '#fff',
                          border: '1px solid #e5e5e5',
                          borderRadius: '4px',
                          fontSize: '0.85rem',
                        }}
                      >
                        <strong>{tenant.name}</strong>
                        {tenant.price && (
                          <span style={{ float: 'right', color: '#6b7280', fontSize: '0.8rem' }}>
                            {tenant.price}
                          </span>
                        )}
                        <br />
                        <span style={{ color: '#666' }}>{tenant.cuisine}</span>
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
            <p style={{ color: '#666', fontSize: '0.9rem' }}>
              Click any tack pin on the map or pick from the list below.
            </p>
          )}

          <h4 style={{ borderTop: '1px solid #ddd', paddingTop: '12px', marginTop: '12px' }}>
            Locations in View ({places.length})
          </h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {places.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onClick={() => setSelectedSpotId(place.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 6px',
                    border: 'none',
                    borderBottom: '1px solid #eee',
                    background: selectedSpot?.id === place.id ? '#e8f1ec' : 'transparent',
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                  }}
                >
                  <strong>{place.name}</strong>
                  <span style={{ float: 'right', color: '#666' }}>
                    {place.distanceMiles.toFixed(2)} mi
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}
