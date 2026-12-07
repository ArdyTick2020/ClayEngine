import { FormatStyle, FormatMedia } from '../../index.js';

// 窗口宽度：cssWindowWidth
FormatMedia('xxx_media', [
  {
    // 浏览器视口宽度大于 768px
    when: 'cssWindowWidth > 768px',
    style: (format) => {
      format().width('100px');
    }
  },
  {
    // 浏览器视口宽度小于 768px
    when: 'cssWindowWidth < 768px',
    style: (format) => {
      format().height('100px');
    }
  }
]);

// 窗口高度：cssWindowHeight
FormatMedia('media_height', [
  {
    when: 'cssWindowHeight > 800px',
    style: (format) => {
      format().height('600px');
    }
  },
  {
    when: 'cssWindowHeight <= 800px',
    style: (format) => {
      format().height('300px');
    }
  }
]);

// 设备 DPI：deviceDpi
FormatMedia('media_device_dpi', [
  {
    when: 'deviceDpi > 300dpi',
    style: (format) => {
      format().width('200px');
    }
  }
]);

// 分辨率 DPI：dpi
FormatMedia('media_dpi', [
  {
    when: 'dpi >= 192dpi',
    style: (format) => {
      format().height('200px');
    }
  }
]);

// 设备像素比：devicePixelRatio
FormatMedia('media_pixel_ratio', [
  {
    when: 'devicePixelRatio > 2',
    style: (format) => {
      format().width('300px');
    }
  }
]);

// 宽高比：aspectRatio
FormatMedia('media_aspect_ratio', [
  {
    when: 'aspectRatio > 16/9',
    style: (format) => {
      format().width('800px');
    }
  },
  {
    when: 'aspectRatio < 4/3',
    style: (format) => {
      format().width('400px');
    }
  }
]);

// 屏幕方向：orientation
FormatMedia('media_orientation', [
  {
    when: 'orientation = landscape',
    style: (format) => {
      format().width('800px');
    }
  },
  {
    when: 'orientation = portrait',
    style: (format) => {
      format().width('400px');
    }
  }
]);

// 系统明暗主题：colorScheme
FormatMedia('media_color_scheme', [
  {
    when: 'colorScheme = light',
    style: (format) => {
      format().backgroundColor('#FFFFFF');
    }
  },
  {
    when: 'colorScheme = dark',
    style: (format) => {
      format().backgroundColor('#222222');
    }
  }
]);

// 减少动态效果：reducedMotion
FormatMedia('media_reduced_motion', [
  {
    when: 'reducedMotion = reduce',
    style: (format) => {
      format().transition({ property: 'all', duration: 0 });
    }
  },
  {
    when: 'reducedMotion = no-preference',
    style: (format) => {
      format().transition({ property: 'all', duration: 300 });
    }
  }
]);

// 指针类型：pointer
FormatMedia('media_pointer', [
  {
    when: 'pointer = fine',
    style: (format) => {
      format().cursor('pointer');
    }
  },
  {
    when: 'pointer = coarse',
    style: (format) => {
      format().padding('16px');
    }
  },
  {
    when: 'pointer = none',
    style: (format) => {
      format().display('block');
    }
  }
]);

// 悬停能力：hover
FormatMedia('media_hover', [
  {
    when: 'hover = hover',
    style: (format) => {
      format().opacity(0.8);
    }
  },
  {
    when: 'hover = none',
    style: (format) => {
      format().opacity(1);
    }
  }
]);

// 色域：colorGamut
FormatMedia('media_color_gamut', [
  {
    when: 'colorGamut = srgb',
    style: (format) => {
      format().color('#409EFF');
    }
  },
  {
    when: 'colorGamut = p3',
    style: (format) => {
      format().color('color(display-p3 0.2 0.5 1)');
    }
  },
  {
    when: 'colorGamut = rec2020',
    style: (format) => {
      format().color('color(rec2020 0.2 0.5 1)');
    }
  }
]);

/* --------------------------------------------------------- */

// 容器宽度：clientWidth
FormatContainer('container_width', [
  {
    when: 'clientWidth > 600px',
    style: (format) => {
      format().width('500px');
    }
  },
  {
    when: 'clientWidth <= 600px',
    style: (format) => {
      format().width('100%');
    }
  }
]);

// 容器高度：clientHeight
FormatContainer('container_height', [
  {
    when: 'clientHeight > 400px',
    style: (format) => {
      format().height('300px');
    }
  }
]);

// CSS 容器宽度：cssContainerWidth
FormatContainer('container_css_width', [
  {
    when: 'cssContainerWidth >= 800px',
    style: (format) => {
      format().display('grid');
      format().gridTemplateColumns('repeat(3, 1fr)');
    }
  }
]);

// CSS 容器高度：cssContainerHeight
FormatContainer('container_css_height', [
  {
    when: 'cssContainerHeight > 500px',
    style: (format) => {
      format().height('400px');
    }
  }
]);

// 内联方向尺寸：inlineSize
FormatContainer('container_inline_size', [
  {
    when: 'inlineSize > 600px',
    style: (format) => {
      format().width('100%');
    }
  }
]);

// 块级方向尺寸：blockSize
FormatContainer('container_block_size', [
  {
    when: 'blockSize > 300px',
    style: (format) => {
      format().height('100%');
    }
  }
]);

// 容器宽高比：aspectRatio
FormatContainer('container_aspect_ratio', [
  {
    when: 'aspectRatio > 16/9',
    style: (format) => {
      format().backgroundColor('#409EFF');
    }
  },
  {
    when: 'aspectRatio < 1/1',
    style: (format) => {
      format().backgroundColor('#67C23A');
    }
  }
]);

// 容器方向：orientation
FormatContainer('container_orientation', [
  {
    when: 'orientation = landscape',
    style: (format) => {
      format().width('100%');
    }
  },
  {
    when: 'orientation = portrait',
    style: (format) => {
      format().height('100%');
    }
  }
]);

// all：所有条件同时成立
FormatMedia('media_all', [
  {
    when: 'cssWindowWidth > 768px and orientation = landscape and colorScheme = dark',
    style: (format) => {
      format().backgroundColor('#222222');
      format().width('800px');
    }
  }
]);

// any：任意一个条件成立
FormatMedia('media_any', [
  {
    when: 'pointer = coarse or hover = none',
    style: (format) => {
      format().padding('16px');
    }
  }
]);

// not：条件取反
FormatMedia('media_not', [
  {
    when: 'not colorScheme = dark',
    style: (format) => {
      format().backgroundColor('#FFFFFF');
    }
  }
]);

// 嵌套组合
FormatMediaContainer([
  {
    when: 'clientWidth > 600px and (orientation = landscape or aspectRatio > 16/9)',
    style: (format) => {
      format().width('100%');
      format().display('grid');
    }
  }
]);

// Media / Container 不需要引入的，他是监听媒体查询的，已经删掉.$media(mqStack)和.$container(cqCompact)了
