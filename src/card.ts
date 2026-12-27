import { HomeAssistant } from 'custom-card-helpers';
import { CSSResultGroup, LitElement, PropertyValues, TemplateResult, css, html } from 'lit';
import { property, state } from 'lit/decorators.js';
import {
  PublicTransportVictoriaAttributes,
  PublicTransportVictoriaCardConfig,
  ServiceStatus
} from './types';

const STATUS_LABELS: Record<ServiceStatus, string> = {
  'on-time': 'On time',
  delayed: 'Delayed',
  early: 'Early',
  scheduled: 'Scheduled',
  live: 'Live'
};

/** The integration creates one sensor per departure, suffixed 0 to 4. */
const SENSOR_COUNT = 5;

/** How often the card re-checks the clock to drop departed services. */
const CLOCK_TICK_MS = 30 * 1000;

/** A service counts as departed once its departure time is this far in the past. */
const DEPARTED_GRACE_MS = 60 * 1000;

class PublicTransportVictoriaCard extends LitElement {
  @property({ attribute: false }) accessor hass!: HomeAssistant;

  @state() private config!: PublicTransportVictoriaCardConfig;

  @state() private now = Date.now();

  private clockTimer?: number;

  public connectedCallback(): void {
    super.connectedCallback();

    this.now = Date.now();

    this.clockTimer = window.setInterval(() => {
      this.now = Date.now();
    }, CLOCK_TICK_MS);
  }

  public disconnectedCallback(): void {
    window.clearInterval(this.clockTimer);

    super.disconnectedCallback();
  }

  public setConfig(config: PublicTransportVictoriaCardConfig): void {
    if (!config?.entity) {
      throw new Error('You need to define an entity');
    }

    this.config = {
      show_status: true,
      show_last_updated: true,
      show_next_services: true,
      ...config
    };
  }

  protected shouldUpdate(changedProps: PropertyValues): boolean {
    if (!this.config) {
      return false;
    }

    if (changedProps.has('config') || changedProps.has('now')) {
      return true;
    }

    const oldHass = changedProps.get('hass') as HomeAssistant | undefined;

    if (!oldHass) {
      return true;
    }

    // The next services live in sibling sensors, which can change while the
    // configured one stays the same, so watch all of them.
    return this.getSensorEntityIds().some(id => oldHass.states[id] !== this.hass.states[id]);
  }

  /** The configured sensor plus its siblings (_0 to _4) when it is the first one. */
  private getSensorEntityIds(): string[] {
    const entityName = this.config.entity;

    if (!entityName.endsWith('0')) {
      return [entityName];
    }

    const baseEntityName = entityName.slice(0, -1);

    return Array.from({ length: SENSOR_COUNT }, (_, i) => `${baseEntityName}${i}`);
  }

  protected getEntity(entityName): any | void {
    if (this.hass && entityName in this.hass.states) {
      return this.hass.states[entityName];
    }
  }

  private getResponseAttributes(entity: any): null | PublicTransportVictoriaAttributes {
    if (entity?.attributes) {
      return entity.attributes as PublicTransportVictoriaAttributes;
    }

    return null;
  }

  private formatTime(datetime: string | null | undefined): string {
    if (!datetime) {
      return '';
    }

    const date = new Date(datetime);

    const padTime = (time: number) => {
      return String(time).padStart(2, '0');
    };

    return `${padTime(date.getHours())}:${padTime(date.getMinutes())}`;
  }

  /** The timetabled time to show the passenger, else the live estimate. */
  private getDepartureTime(entity): string | null {
    const attributes = this.getResponseAttributes(entity);

    return attributes?.scheduled_departure_utc || attributes?.estimated_departure_utc || null;
  }

  /** When the service will actually leave: the live estimate, else the timetable. */
  private getExpectedDepartureTime(entity): string | null {
    const attributes = this.getResponseAttributes(entity);

    return attributes?.estimated_departure_utc || attributes?.scheduled_departure_utc || null;
  }

  /**
   * The integration only polls PTV every 10 minutes, so between polls its
   * sensors still hold services that have already left.
   */
  private hasDeparted(entity): boolean {
    const expected = this.getExpectedDepartureTime(entity);

    if (!expected) {
      return false;
    }

    return new Date(expected).valueOf() < this.now - DEPARTED_GRACE_MS;
  }

  /** Sensors that hold a departure which has not left yet, soonest first. */
  private getUpcomingServices(): any[] {
    return this.getSensorEntityIds()
      .map(id => this.getEntity(id))
      .filter(entity => entity && this.getDepartureTime(entity) && !this.hasDeparted(entity));
  }

  /**
   * Minutes between the live estimate and the timetable: positive when late,
   * negative when early. Null when either time is missing.
   */
  private getDelayedTimeInMinutes(entity): number | null {
    const attributes = this.getResponseAttributes(entity);

    if (!attributes?.scheduled_departure_utc || !attributes?.estimated_departure_utc) {
      return null;
    }

    const scheduledTime = new Date(attributes.scheduled_departure_utc);

    const estimatedTime = new Date(attributes.estimated_departure_utc);

    return Math.round((estimatedTime.valueOf() - scheduledTime.valueOf()) / 1000 / 60);
  }

  /**
   * PTV only sends an estimated departure while a service is tracked live, so
   * a missing estimate means "timetabled, no live data yet", not "cancelled".
   * The integration exposes no cancellation signal, so there is no such status.
   */
  private getStatus(entity): ServiceStatus | null {
    const attributes = this.getResponseAttributes(entity);

    if (!attributes?.estimated_departure_utc) {
      return attributes?.scheduled_departure_utc ? 'scheduled' : null;
    }

    const delay = this.getDelayedTimeInMinutes(entity);

    if (delay === null) {
      // Tracked live, but there is no timetabled time to compare against.
      return 'live';
    }

    if (delay > 0) {
      return 'delayed';
    }

    return delay < 0 ? 'early' : 'on-time';
  }

  private _renderDelay(entity, className: string): TemplateResult | string {
    const status = this.getStatus(entity);

    const delay = this.getDelayedTimeInMinutes(entity);

    if (!delay || (status !== 'delayed' && status !== 'early')) {
      return '';
    }

    return html`<div class="${className} ${className}--${status}">
      <div class="delay-label">${delay > 0 ? `+${delay}` : delay}</div>
    </div>`;
  }

  private _renderExpress(entity): TemplateResult | string {
    return this.getResponseAttributes(entity)?.is_express
      ? html`<span class="express-badge">Express</span>`
      : '';
  }

  private _renderNextServices(nextServices: any[]): TemplateResult | void {
    if (nextServices.length === 0) {
      return;
    }

    return html`<div class="next-services">
      Next services:
      ${nextServices.map(service => {
        const status = this.getStatus(service)!;

        return html`
          <div class="next-service">
            ${this._renderExpress(service)}
            <div class="next-service-time">${this.formatTime(this.getDepartureTime(service))}</div>
            ${this._renderDelay(service, 'service-delay')}
            <div class="next-service-status service-status-${status}">${STATUS_LABELS[status]}</div>
          </div>
        `;
      })}
    </div>`;
  }

  private _renderServiceTimes(entity): TemplateResult | void {
    const attributes = this.getResponseAttributes(entity);

    let arrival, departure;

    if (attributes?.scheduled_departure_utc) {
      departure = html` <div class="train-times__col">
        <div class="train-times__title">Scheduled</div>
        <div class="train-times__time">${this.formatTime(attributes?.scheduled_departure_utc)}</div>
      </div>`;
    }

    if (attributes?.estimated_departure_utc) {
      arrival = html` <div class="train-times__col">
        <div class="train-times__title">Actual</div>
        <div class="train-times__time">
          ${this.formatTime(attributes?.estimated_departure_utc)}
          ${this._renderDelay(entity, 'train-time-delay')}
        </div>
      </div>`;
    }

    if (arrival || departure) {
      return html`<div class="train-times">${departure} ${arrival}</div>`;
    }
  }

  private _renderServiceStatus(entity): TemplateResult | void {
    const status = this.getStatus(entity);

    if (!status) {
      return;
    }

    const express = this.getResponseAttributes(entity)?.is_express ? ' (express)' : '';

    if (status === 'scheduled') {
      return html`<ha-alert alert-type="info">
        Next service${express} is scheduled, no live data yet</ha-alert
      >`;
    }

    if (status === 'delayed') {
      return html`<ha-alert alert-type="warning">Next service${express} is delayed</ha-alert>`;
    }

    if (status === 'early') {
      return html`<ha-alert alert-type="info">Next service${express} is running early</ha-alert>`;
    }

    if (status === 'live') {
      return html`<ha-alert alert-type="success">Next service${express} is tracked live</ha-alert>`;
    }

    return html`<ha-alert alert-type="success">
      <ha-icon class="title_icon" icon="mdi:bus-clock"></ha-icon>On time${express}</ha-alert
    >`;
  }

  protected _renderLastUpdated(): TemplateResult | void {
    const entity = this.getEntity(this.config.entity);

    if (entity && entity.last_updated) {
      const date = new Date(entity.last_updated);

      return html`<div class="last_updated">
        Last Updated: <span class="date">${date.toLocaleString()}</span>
      </div>`;
    }
  }

  private formatFriendlyName(friendyName: string | undefined): string | null {
    if (friendyName) {
      return friendyName.slice(0, -1).trim();
    }

    return null;
  }

  protected render(): TemplateResult | void {
    const entity = this.getEntity(this.config.entity);

    if (!entity) {
      return;
    }

    const [nextService, ...laterServices] = this.getUpcomingServices();

    let body: TemplateResult;

    if (entity.state === 'unavailable') {
      // The integration's last update failed; its sensors carry no departures.
      body = html`<ha-alert alert-type="error">Departure data is unavailable</ha-alert>`;
    } else if (!nextService) {
      body = html`<ha-alert alert-type="info">No upcoming departures</ha-alert>`;
    } else {
      body = html`
        ${this.config.show_status ? this._renderServiceStatus(nextService) : ''}
        ${this._renderServiceTimes(nextService)}
        ${this.config.show_next_services ? this._renderNextServices(laterServices) : ''}
      `;
    }

    return html`
      <ha-card
        .label=${`'Public Transport Victoria': ${this.config.entity || 'No Entity Defined'}`}
      >
        <div class="card-content ${this.config.theme}_theme">
          <div class="title">
            <ha-icon class="title_icon" icon="mdi:train-bus"></ha-icon>
            <div class="title_inner">
              ${this.config.name
                ? this.config.name
                : entity
                  ? this.formatFriendlyName(entity.attributes.friendly_name)
                  : 'Public Transport Victoria'}
            </div>
          </div>
          ${body}
          ${this.config.show_last_updated
            ? html`<div class="content-footer">${this._renderLastUpdated()}</div>`
            : ''}
        </div>
      </ha-card>
    `;
  }

  static get styles(): CSSResultGroup {
    return css`
      .title {
        font-weight: bold;
        display: flex;
        gap: 8px;
        margin-bottom: 20px;
      }

      ha-alert {
        margin-top: 8px;
      }

      .train-times {
        display: flex;
        gap: 8px;
        align-items: center;
        text-align: center;
        margin-top: 8px;
        position: relative;
        flex-wrap: wrap;
        font-weight: bold;
      }

      .train-times .train-times__time {
        font-weight: normal;
        font-size: larger;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .train-times .train-times__col {
        border-radius: 5px;
        padding: 8px;
        flex: 1;
      }

      .train-times .train-times__col h2 {
        margin: 0;
        margin-bottom: 8px;
      }

      .last_updated {
        margin-top: 14px;
        text-align: right;
        font-size: 0.8em;
      }

      .last_updated .date {
        font-style: italic;
      }

      .next-services {
        margin-top: 30px;
        font-size: 18px;
        font-weight: bold;
      }

      .next-service {
        margin-top: 4px;
        display: flex;
        flex-direction: row;
        font-size: 14px;
        background: var(--input-fill-color);
        justify-content: end;
        padding: 10px;
      }

      .service-delay,
      .train-time-delay {
        padding-left: 4px;
      }

      .service-delay--delayed,
      .train-time-delay--delayed {
        color: var(--warning-color);
      }

      .service-delay--early,
      .train-time-delay--early {
        color: var(--info-color);
      }

      .next-service-status {
        margin-left: 20px;
        width: 80px;
      }

      .service-status-scheduled {
        color: var(--secondary-text-color);
      }

      .service-status-live {
        color: var(--success-color);
      }

      .service-status-early {
        color: var(--info-color);
      }

      .express-badge {
        margin-right: auto;
        padding: 0 6px;
        border-radius: 4px;
        font-size: 12px;
        line-height: 18px;
        color: var(--text-primary-color);
        background: var(--primary-color);
      }

      .service-status-on-time {
        color: var(--success-color);
      }

      .service-status-delayed {
        color: var(--warning-color);
      }

      /* Colours */
      .train-times .train-times__col .arrow {
        color: var(--secondary-text-color);
      }
      .train-times .train-times__col {
        background: var(--input-fill-color);
      }
    `;
  }
}

customElements.define('public-transport-victoria-card', PublicTransportVictoriaCard);
