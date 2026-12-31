// The game layer's public surface, imported by the UI.

export * from './edits'
export * from './store'
export * from './labels'
export { frameLabels } from './frameLabels'
export { wellArchitectedShortfalls } from './starShortfalls'
export { createSkyView, type SkyView, type SkyCallbacks } from './skyView'
export {
  cloudDragFor,
  cloudDrop,
  TRAY,
  trayDragAt,
  type CloudDrag,
  type CloudDrop,
  type TrayDrag,
} from './trayDrag'
export {
  layoutScene,
  readoutOnBoard,
  skyExtrasOf,
  centreOf,
  cloudlingPosition,
  STAGE,
  SKY,
  BAND_OF,
  bandOf,
  GENUS_OF,
  spriteIdOf,
  spriteSize,
  type DropZone,
  type Rect,
  type Point,
} from './layout'
export { playSound, unlockAudio, applyVolumeSettings, type SoundId } from './sound'
export { OBJECTIVE_TICK_MS, VERDICT_MS, objectiveTickTimes, objectivesTickedBy } from './reveal'
export * from './storage'
export {
  onTour,
  tourAnswered,
  tourAt,
  tourFor,
  tourOpens,
  tourView,
  type TourPlace,
  type TourView,
} from './tour'
export {
  crowdLog,
  fleetSizes,
  logStretches,
  minuteLabel,
  membersFailed,
  membersTimedOut,
  playedTicks,
  settledFrom,
  TICK_DURATION,
  STATION_BOARD,
  WEATHER_STATION_AREA,
  type LogEntry,
  type LogStretch,
} from './crowdPlayback'
export { pipelineLog, type PipelineLogEntry } from './pipelinePlayback'
export {
  canAskProfessor,
  listOf,
  PROFESSOR_NAME,
  professorAdvises,
  professorSays,
} from './professor'
export { CAPTION_FONT, drawCloud, drawCloudling, drawKite, drawString } from './placeholderArt'
export { standsUnderLog } from './bubble'
export { ART, artPicture, loadArt, type ArtId } from './art'
export {
  contrastRatio,
  INK,
  INK_SOFT,
  NEUTRAL_UI,
  PAPER,
  REGION_UI,
  themeVariables,
  type UiTheme,
} from './uiTheme'
export {
  drawFlight,
  FLIGHT_MS,
  FLIGHT_STILL_MS,
  flightBetween,
  flightProgress,
  routeBetween,
  type FlightFrame,
  nameOf,
  type Departure,
} from './segue'
export * from './opening'
export { levelDone } from './speech'
export { earnedMore, lastWords, resultsToHand, standing as endingStanding } from './lastWords'
export { soundOfCompletion } from './changeSounds'
