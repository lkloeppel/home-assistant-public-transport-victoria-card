# Home Assistant Card for Public Transport Victoria

A custom Home Assistant dashboard card that shows the next departures from a Public Transport Victoria (PTV) stop, with live delays when PTV has them. It works with trains, trams and buses.

It reads the sensors created by the [public_transport_victoria](https://github.com/bremor/public_transport_victoria) integration, which you need to install and set up first. The card is written for version 0.8 of the integration.

[![License][license-shield]](LICENSE)
[![hacs][hacs-badge]][hacs-url]
[![release][release-badge]][release-url]
![downloads][downloads-badge]

![Card showing a delayed next service, followed by one on-time and three scheduled services](https://raw.githubusercontent.com/lkloeppel/home-assistant-public-transport-victoria-card/master/screenshot.png)

## Usage

The integration creates five sensors for each stop you set up, one per upcoming departure, with entity IDs ending in `_0` to `_4`. Point the card at the first one (`_0`). The card reads the other four itself to fill in **Next services**.

Add the card to a dashboard with the manual (YAML) card editor:

```yaml
type: custom:public-transport-victoria-card
entity: sensor.williamstown_line_to_city_flinders_street_from_seddon_station_0
```

## Options

| Name                 | Type    | Requirement  | Description                                                                | Default                          |
| -------------------- | ------- | ------------ | -------------------------------------------------------------------------- | -------------------------------- |
| `type`               | string  | **Required** | `custom:public-transport-victoria-card`                                    |                                  |
| `entity`             | string  | **Required** | The first departure sensor (ending in `_0`)                                |                                  |
| `name`               | string  | **Optional** | Card title                                                                 | Sensor name, without the number  |
| `show_status`        | boolean | **Optional** | Show the status alert for the next service (on time, delayed and so on)   | `true`                           |
| `show_last_updated`  | boolean | **Optional** | Show when the configured sensor (`_0`) last changed                        | `true`                           |
| `show_next_services` | boolean | **Optional** | Show up to four more departures under the next service                     | `true`                           |

## Service status

The status shown for each departure comes from the sensor's `scheduled_departure_utc` and `estimated_departure_utc` attributes:

| Status    | Meaning                                                                         |
| --------- | ------------------------------------------------------------------------------- |
| On time   | PTV is tracking the service live and the estimate matches the timetable         |
| Delayed   | The live estimate is later than the timetable (shown as `+N` minutes)           |
| Early     | The live estimate is earlier than the timetable (shown as `-N` minutes)         |
| Scheduled | PTV has no live data for the service yet, so only the timetabled time is known  |
| Live      | PTV is tracking the service live but sent no timetabled time to compare against |

PTV usually only sends live estimates for the next few departures, so later ones normally show as **Scheduled** until PTV starts tracking them. Express services get an **Express** badge.

The integration polls PTV every 10 minutes. Between polls, the card hides services that left more than a minute ago and moves the next one up. If the integration can't reach PTV, the card shows "Departure data is unavailable".

The integration doesn't report cancellations, so the card can't show a service as cancelled.

## Install with HACS

1. In Home Assistant, open **HACS**.
2. Open the menu (⋮) in the top right and choose **Custom repositories**.
3. Enter `https://github.com/lkloeppel/home-assistant-public-transport-victoria-card` as the repository and choose **Dashboard** as the type, then select **Add**.
4. Search HACS for **Public Transport Victoria Card**, open it and select **Download**.
5. Refresh your browser so the dashboard loads the card.

## Install manually

1. Download `card.js` from the [latest release][release-url].
2. Copy it to `<config>/www/public-transport-victoria-card/card.js` on your Home Assistant instance. Create the folders if they don't exist. If you had to create `www`, restart Home Assistant.
3. Go to **Settings → Dashboards**, open the menu (⋮) in the top right and choose **Resources**. If you don't see **Resources**, turn on **Advanced mode** in your user profile.
4. Select **Add resource** and enter:
   - URL: `/local/public-transport-victoria-card/card.js`
   - Resource type: **JavaScript module**
5. Refresh your browser.

## Build from source

You need Node.js 18 or later and Yarn 1.

```bash
yarn install
yarn build
```

This lints the code and writes `dist/card.js`. Install that file using the manual steps above, from step 2.

To publish a release, attach `dist/card.js` and `dist/card.js.LICENSE.txt` to the GitHub release. HACS downloads `card.js` from the release, and `dist/` isn't committed.

## Credits

Based on the [Boilerplate Card](https://github.com/custom-cards/boilerplate-card) by [@iantrich](https://www.github.com/iantrich), the community template for Home Assistant custom cards.

Inspiration and initial code from [@crismc](https://github.com/crismc)'s [National Rail Times card](https://github.com/crismc/homeassistant_nationalrailtimes_lovelace).

<!-- Badges -->
[license-shield]: https://img.shields.io/github/license/lkloeppel/home-assistant-public-transport-victoria-card?style=flat-square
[hacs-url]: https://github.com/hacs/integration
[hacs-badge]: https://img.shields.io/badge/hacs-custom-orange.svg?style=flat-square
[release-badge]: https://img.shields.io/github/v/release/lkloeppel/home-assistant-public-transport-victoria-card?style=flat-square
[downloads-badge]: https://img.shields.io/github/downloads/lkloeppel/home-assistant-public-transport-victoria-card/total?style=flat-square

<!-- References -->
[release-url]: https://github.com/lkloeppel/home-assistant-public-transport-victoria-card/releases/latest
