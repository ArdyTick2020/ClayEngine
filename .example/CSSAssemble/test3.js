import { FormatStyle, FormatMedia, FormatContainer, FormatMediaContainer, FormatSupports, FormatLayer } from '../../.target/clay-engine-js/index.js';

const media = FormatMedia('wide-screen', [{
  when: ['cssWindowWidth', '>=', 768],
  style: format => format().display('grid').gridTemplateColumns('repeat(3, 1fr)'),
}]);
const container = FormatContainer('compact-card', [{
  when: ['clientWidth', '<', 600],
  style: format => format().padding('12px'),
}]);
const combined = FormatMediaContainer('responsive-card', [{
  when: {
    media: ['orientation', '=', 'landscape'],
    container: ['clientWidth', '>', 600],
    containerName: 'card',
  },
  style: format => format().display('grid').gridTemplateColumns('repeat(2, 1fr)'),
}]);
const supports = FormatSupports('grid-support', [{
  when: ['display', 'grid'],
  style: format => format().gap('16px'),
}]);
const layer = FormatLayer('components', format => format().borderRadius('8px'));

const style = FormatStyle()
  .media(media)
  .containerRule(container)
  .mediaContainer(combined)
  .supports(supports)
  .layer(layer)
  .format();
console.log(style);
style.release();
media.release();
container.release();
combined.release();
supports.release();
layer.release();
