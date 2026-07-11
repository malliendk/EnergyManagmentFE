import {RawSupervisorDTO} from '../core/api/api-types';

/**
 * Supervisor catalog entry, straight off the backend schema.
 *
 * NOTE (backend gap, flagged for the owner/backend agent): `GameDTO` carries
 * no `supervisor` sub-object — no chosen supervisor id, no current perk
 * levels — even though `PUT /api/games/{id}/supervisor/perks` exists and
 * returns a full `GameDTO`. F1 works around this with `SessionStore`, which
 * remembers the catalog supervisor chosen at game creation and applies
 * perk-level increments optimistically (not server truth). Closing this gap
 * (adding `GameDTO.supervisor` or a `GET .../supervisor` endpoint) is needed
 * before F7's "stars/levels render only from GameDTO" acceptance bar can be
 * met for real.
 */
export type Supervisor = RawSupervisorDTO;
