import { LovelaceCardConfig } from 'custom-card-helpers';

export interface PublicTransportVictoriaCardConfig extends LovelaceCardConfig {
  type: string;
  name?: string;
  entity: string;
  show_status?: boolean;
  show_last_updated?: boolean;
  show_next_services?: boolean;
}

/**
 * Attributes exposed by the public_transport_victoria integration (0.8.x).
 *
 * Each sensor carries the raw PTV departure row. `estimated_departure_utc` is
 * null whenever PTV has no live tracking for the run (usually anything more
 * than a few minutes away); that does not mean the service is cancelled.
 * Since 0.8.1 `scheduled_departure_utc` can also be null, as long as the
 * estimate is present.
 */
export interface PublicTransportVictoriaAttributes {
  at_platform: boolean;
  attribution: string;
  departure: string;
  departure_note?: string;
  departure_sequence: number;
  direction_id: number;
  disruption_ids: number[];
  estimated_departure_utc: string | null;
  flags: string;
  friendly_name: string;
  is_express?: boolean;
  platform_number: string | null;
  route_id: number;
  run_id: number;
  run_ref: string;
  scheduled_departure_utc: string | null;
  stop_id: number;
}

export type ServiceStatus = 'on-time' | 'delayed' | 'early' | 'scheduled' | 'live';
