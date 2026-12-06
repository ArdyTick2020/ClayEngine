/**
 * Clay Engine 运行时入口适配器
 *
 * 严格直接导入经 `npm run build:js` 生成并拷贝至 `src/vendor/clay-engine` 的 JS 构建产物，
 * 绝不直接引用仓库根目录的 TypeScript 源码。
 */
export {
  // AutoData
  onRef,
  waitRef,
  paceRef,
  lockRef,
  limitRef,
  historyRef,
  asyncRef,
  localRef,
  sessionRef,
  DataItem,
  // CSSAssembler
  FormatStyle,
  StyleChain,
  FormatKeyframe,
  FormatMixin,
  FormatMedia,
  FormatContainer,
  StyleBucket,
  styleBucket,
  loadStyle,
  getStyleText,
  CSS_IN_JS,
  DynamicCSS,
  cssVar,
  keyframeRef,
  animation,
  transition,
  releaseStyle,
  supportsStyle,
  propertyNames,
  StyleItem,
  inherit,
  initial,
  unset,
  revert,
  // Public
  Global,
  Ioc,
  ioc,
  TelCharacter,
  TelPacket,
  _Mutex,
  mutex,
} from '@clay-engine/index.js';

// decstruct 与 perform 未在 index.ts 根入口再导出，从同一 JS 构建产物子路径导入
export { DecorativeStruct, PERFORM_MARKS } from '@clay-engine/Public/decstruct.js';
export { OJStatus, perform_execute } from '@clay-engine/Public/perform.js';

export const CLAY_ENGINE_META = Object.freeze({
  artifactSource: '.target/clay-engine-js (copied to src/vendor/clay-engine)',
  mode: 'ESM JavaScript Build Output',
});
