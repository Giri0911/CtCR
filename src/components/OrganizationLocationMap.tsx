"use client";

import { useEffect, useRef, useState } from "react";

const DEFAULT_CENTER = { latitude: 20.5937, longitude: 78.9629 };

function parseCoordinates(value) {
  const match = value?.trim().match(
    /^([+-]?\d+(?:\.\d+)?)\s*(?:\u00C2?\u00B0)?\s*([NS])?\s*,\s*([+-]?\d+(?:\.\d+)?)\s*(?:\u00C2?\u00B0)?\s*([EW])?$/i
  );
  if (!match) return null;

  let latitude = Number(match[1]);
  let longitude = Number(match[3]);
  if (match[2]) latitude = Math.abs(latitude) * (match[2].toUpperCase() === "S" ? -1 : 1);
  if (match[4]) longitude = Math.abs(longitude) * (match[4].toUpperCase() === "W" ? -1 : 1);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

function formatCoordinates(latitude, longitude) {
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

function getOpenStreetMapUrl(searchQuery, coordinates) {
  if (!coordinates) {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(searchQuery)}`;
  }
  return `https://www.openstreetmap.org/?mlat=${coordinates.latitude}&mlon=${coordinates.longitude}#map=16/${coordinates.latitude}/${coordinates.longitude}`;
}

export default function OrganizationLocationMap({
  name,
  address,
  geoLocation,
  editable = false,
  onGeoLocationChange
}: {
  name: string;
  address: string;
  geoLocation: string;
  editable?: boolean;
  onGeoLocationChange?: (value: string) => void;
}) {
  const coordinates = parseCoordinates(geoLocation || "");
  const searchQuery = [name, address, geoLocation].filter(Boolean).join(", ");
  const mapUrl = getOpenStreetMapUrl(searchQuery, coordinates);
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const geoLocationRef = useRef(geoLocation);
  const onGeoLocationChangeRef = useRef(onGeoLocationChange);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isAddressSearchOpen, setIsAddressSearchOpen] = useState(false);
  const [addressSearch, setAddressSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    geoLocationRef.current = geoLocation;
    onGeoLocationChangeRef.current = onGeoLocationChange;
  }, [geoLocation, onGeoLocationChange]);

  const shouldShowMap = editable ? isPickerOpen : Boolean(coordinates);

  useEffect(() => {
    if (!shouldShowMap || !mapContainerRef.current) return undefined;

    let cancelled = false;
    let map;

    import("leaflet")
      .then(({ default: L }) => {
        if (cancelled || !mapContainerRef.current) return;

        const initialCoordinates = parseCoordinates(geoLocationRef.current || "");
        const center = initialCoordinates || DEFAULT_CENTER;
        map = L.map(mapContainerRef.current, {
          zoomControl: editable,
          scrollWheelZoom: false,
          dragging: editable,
          doubleClickZoom: editable,
          touchZoom: editable,
          boxZoom: editable,
          keyboard: editable
        }).setView([center.latitude, center.longitude], initialCoordinates ? 15 : 5);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);

        mapRef.current = map;
        const markerIcon = L.divIcon({
          className: "organization-location-marker",
          html: '<span aria-hidden="true"></span>',
          iconSize: [24, 36],
          iconAnchor: [12, 34]
        });

        const setMarker = (latitude, longitude) => {
          if (markerRef.current) {
            markerRef.current.setLatLng([latitude, longitude]);
          } else {
            markerRef.current = L.marker([latitude, longitude], {
              icon: markerIcon,
              title: "Organization location",
              keyboard: false
            }).addTo(map);
          }
        };

        if (initialCoordinates) {
          setMarker(initialCoordinates.latitude, initialCoordinates.longitude);
        }

        if (editable) {
          map.on("click", (event) => {
            const { lat, lng } = event.latlng;
            setMarker(lat, lng);
            onGeoLocationChangeRef.current?.(formatCoordinates(lat, lng));
            setMapError("");
          });
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Unable to load the OpenStreetMap location picker.", error);
        setMapError("The map could not load. Check your internet connection and try again.");
      });

    return () => {
      cancelled = true;
      if (map) {
        map.off();
        map.remove();
      }
      if (mapRef.current === map) mapRef.current = null;
      markerRef.current = null;
    };
  }, [editable, shouldShowMap]);

  useEffect(() => {
    if (!shouldShowMap || !mapRef.current) return;

    const updatedCoordinates = parseCoordinates(geoLocation || "");
    if (!updatedCoordinates) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const position = [updatedCoordinates.latitude, updatedCoordinates.longitude];
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
    } else {
      import("leaflet").then(({ default: L }) => {
        if (!mapRef.current || markerRef.current) return;
        const markerIcon = L.divIcon({
          className: "organization-location-marker",
          html: '<span aria-hidden="true"></span>',
          iconSize: [24, 36],
          iconAnchor: [12, 34]
        });
        markerRef.current = L.marker(position, {
          icon: markerIcon,
          title: "Organization location",
          keyboard: false
        }).addTo(mapRef.current);
      });
    }
    mapRef.current.panTo(position);
  }, [geoLocation, shouldShowMap]);

  const toggleAddressSearch = () => {
    if (!isAddressSearchOpen) {
      setAddressSearch(address?.trim() || "");
      setMapError("");
    }
    setIsAddressSearchOpen((open) => !open);
  };

  const findAddress = async () => {
    const query = addressSearch.trim();
    if (!query) {
      setMapError("Enter an address or place to search.");
      return;
    }

    setIsSearching(true);
    setMapError("");
    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        limit: "1",
        q: query
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        { headers: { Accept: "application/json" } }
      );
      if (!response.ok) {
        throw new Error(`Address lookup returned HTTP ${response.status}.`);
      }

      const results = await response.json();
      const latitude = Number(results?.[0]?.lat);
      const longitude = Number(results?.[0]?.lon);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        setMapError("No matching address found. Try a more specific address or pin the map directly.");
        return;
      }

      onGeoLocationChangeRef.current?.(formatCoordinates(latitude, longitude));
      setMapError("");
    } catch (error) {
      console.error("Unable to find the organization address.", error);
      setMapError("Address search failed. Check your internet connection or pin the map directly.");
    } finally {
      setIsSearching(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapError("Location access is not available in this browser.");
      return;
    }

    setIsLocating(true);
    setMapError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onGeoLocationChangeRef.current?.(formatCoordinates(coords.latitude, coords.longitude));
        setIsLocating(false);
      },
      (error) => {
        setMapError(error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access or place the pin on the map."
          : "Unable to get your location. Try searching for an address or place the pin on the map.");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 12_000 }
    );
  };

  return (
    <section className="organization-location-map" aria-label={`${name} location map`}>
      <div className="organization-location-map-heading">
        <div className="organization-location-map-title">
          <h3>{editable ? "Organization location" : "Location map"}</h3>
          {editable && (
            <span className={coordinates ? "location-pin-status is-set" : "location-pin-status"}>
              {coordinates ? "Pin set" : "Optional"}
            </span>
          )}
        </div>
        {editable ? (
          <div className="organization-location-map-actions">
            {isPickerOpen && (
              <>
                <button
                  className="organization-location-search"
                  type="button"
                  onClick={useCurrentLocation}
                  disabled={isLocating}
                >
                  {isLocating ? "Locating..." : "Use current location"}
                </button>
                <button
                  className="organization-location-search"
                  type="button"
                  onClick={toggleAddressSearch}
                >
                  {isAddressSearchOpen ? "Close search" : "Find address"}
                </button>
              </>
            )}
            <button
              className="organization-location-toggle"
              type="button"
              aria-expanded={isPickerOpen}
              onClick={() => {
                if (isPickerOpen) {
                  setIsAddressSearchOpen(false);
                  setMapError("");
                }
                setIsPickerOpen((open) => !open);
              }}
            >
              {isPickerOpen ? "Hide map" : "Choose on map"}
            </button>
          </div>
        ) : coordinates ? (
          <a href={mapUrl} target="_blank" rel="noreferrer">
            Open in OpenStreetMap
          </a>
        ) : null}
      </div>
      {editable && isPickerOpen && isAddressSearchOpen && (
        <div
          className="organization-location-search-form"
          role="search"
        >
          <input
            className="organization-location-search-input"
            type="search"
            aria-label="Search address or place"
            placeholder="Enter an address, city, or place"
            autoComplete="street-address"
            autoFocus
            value={addressSearch}
            onChange={(event) => setAddressSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                findAddress();
              }
            }}
            disabled={isSearching}
          />
          <button
            className="organization-location-search"
            type="button"
            onClick={findAddress}
            disabled={isSearching}
          >
            {isSearching ? "Searching..." : "Search"}
          </button>
          <button
            className="organization-location-search-cancel"
            type="button"
            onClick={() => {
              setIsAddressSearchOpen(false);
              setMapError("");
            }}
            disabled={isSearching}
          >
            Cancel
          </button>
        </div>
      )}
      {editable ? (
        <>
          {isPickerOpen ? (
            <>
              <div
                className="organization-location-picker leaflet-location-map"
                ref={mapContainerRef}
                aria-label="Interactive map. Click to place the organization location pin."
              />
              <p aria-live="polite">
                {coordinates
                  ? `Pinned at ${formatCoordinates(coordinates.latitude, coordinates.longitude)}. Click the map to move the pin.`
                  : "Use Find address to search for a place, or click the map to place a pin."}
              </p>
            </>
          ) : (
            <p className="organization-location-map-summary">
              {coordinates
                ? "Your organization pin is set. Choose on map to adjust it."
                : "Choose on map to set your organization's precise location."}
            </p>
          )}
          {mapError && <p className="organization-location-map-error" role="alert">{mapError}</p>}
        </>
      ) : coordinates ? (
        <div
          className="organization-location-map-viewer leaflet-location-map"
          ref={mapContainerRef}
          aria-label={`${name} location on OpenStreetMap`}
        />
      ) : (
        <div className="organization-location-map-empty">
          <p>Add valid latitude and longitude coordinates to show a precise map pin.</p>
          <a href={mapUrl} target="_blank" rel="noreferrer">
            Search this address on OpenStreetMap
          </a>
        </div>
      )}
      {!editable && mapError && <p className="organization-location-map-error" role="alert">{mapError}</p>}
    </section>
  );
}
