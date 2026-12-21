// GPT Image limits and request options shared by the canvas and the Images API.
window.LightCanvasSizing = (() => {
  const modelIds = [
    'gpt-image-2', 'gpt-image-2-2026-04-21',
    'gpt-image-2.5-flare', 'gpt-image-2.5-flare-2026-09-08',
    'gpt-image-2.5-sunburst', 'gpt-image-2.5-sunburst-2026-09-08',
    'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'
  ];
  const qualities = ['auto', 'low', 'medium', 'high'];
  const formats = ['png', 'jpeg', 'webp'];
  const backgrounds = ['auto', 'opaque', 'transparent'];
  const complexity = ['low', 'medium', 'high'];
  const svgEfforts = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  const mimeTypes = {png:'image/png', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', svg:'image/svg+xml'};
  const edges = {auto:1024, '1k':1024, '2k':2048, '4k':3840};
  const minPixels = 655360, maxPixels = 8294400, maxEdge = 3840;
  const gcd = (a,b) => b ? gcd(b,a%b) : a;
  const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const supportsCompression = format => format === 'jpeg' || format === 'webp';

  function capabilities(model) {
    if (!modelIds.includes(model)) return null;
    const version = model.startsWith('gpt-image-2.6') ? '2.6' : model.startsWith('gpt-image-2.5') ? '2.5' : '2';
    return {
      version,
      qualities: version === '2' ? qualities : [...qualities, 'xhigh', 'max'],
      formats: version === '2.6' ? [...formats, 'svg', 'gif'] : formats,
      backgrounds,
      complexity: version === '2.6' ? complexity : null,
      svgEfforts: version === '2.6' ? svgEfforts : null
    };
  }

  function parseSize(size, gif) {
    const match = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(String(size).trim());
    if (!match) throw Error('请输入宽 × 高，例如 3840x2160。');
    const width = Number(match[1]), height = Number(match[2]);
    if (!inRange(width,16,maxEdge) || !inRange(height,16,maxEdge)) throw Error('图片的每边须为 16 至 3840 像素。');
    if (width % 16 || height % 16) throw Error('宽和高都必须是 16 的倍数。');
    if (gif) return [width,height]; // GIF frame and request budgets are model-specific.
    if (Math.max(width,height) > 3 * Math.min(width,height)) throw Error('长边不能超过短边的 3 倍。');
    if (!inRange(width * height,minPixels,maxPixels)) throw Error('总像素数须在 655,360 到 8,294,400 之间。');
    return [width,height];
  }

  function plan(model,params={}) {
    const supported = capabilities(model);
    let ratio = params.imageAspectRatio || 'auto';
    const tier = params.imageResolution || 'auto';
    if (supported && (tier === 'custom' || (ratio === 'auto' && tier === 'auto' && params.size && params.size !== 'auto'))) {
      const [width,height] = parseSize(params.size,params.outputFormat === 'gif');
      const factor = gcd(width,height);
      return delivery(supported, `${width/factor}:${height/factor}`, 'custom', width, height);
    }
    if (tier === 'auto' && ratio === 'auto') return null;
    if (ratio === 'auto' && supported) ratio = tier === '4k' ? '16:9' : '1:1';
    if (ratio === 'auto') throw Error('请选择画面比例后再指定分辨率。');
    const parts = ratio.split(':').map(Number), edge = edges[tier];
    if (parts.length !== 2 || !parts.every(n => inRange(n,1,100)) || !edge) throw Error('图片比例或分辨率无效。');
    let [width,height] = parts;
    const factor = gcd(width,height);
    width = width/factor*16;
    height = height/factor*16;
    if (/^gpt-image-1(?:$|[.-])/.test(model)) {
      const size = {'1:1':[1024,1024], '3:2':[1536,1024], '2:3':[1024,1536]}[ratio];
      if (!size || !['auto','1k'].includes(tier)) throw Error('此模型仅支持 1K 的 1:1、3:2、2:3。');
      return delivery(null, ratio, '1k', ...size);
    }
    const longEdge = Math.max(width,height);
    const minScale = Math.ceil(Math.sqrt(minPixels/(width*height)));
    const maxScale = Math.min(Math.floor(maxEdge/longEdge),Math.floor(Math.sqrt(maxPixels/(width*height))));
    const targetScale = Math.max(Math.round(edge/longEdge),minScale);
    if (longEdge > 3 * Math.min(width,height) || minScale > maxScale || (!supported && targetScale > maxScale)) {
      throw Error('所选尺寸或比例超出原生尺寸限制。');
    }
    const scale = Math.min(targetScale,maxScale);
    return delivery(supported, ratio, tier === 'auto' ? '1k' : tier, width*scale, height*scale, targetScale > maxScale);
  }

  function delivery(capability, aspectRatio, resolution, width, height, limited = false) {
    const apiSize = `${width}x${height}`;
    const experimental = capability?.version === '2.5' && width * height > 3686400;
    const note = [
      limited ? '已按所选比例取像素上限内的最大原生尺寸。' : '按显示尺寸请求 API 原图。',
      experimental ? 'GPT Image 2.5 将此尺寸标为实验性。' : ''
    ].filter(Boolean).join('');
    return {aspectRatio,resolution,requestedSize:apiSize,apiSize,method:'native',verified:!!capability,note:capability ? note : '此尺寸以供应商支持为准。'};
  }

  function preview(model,params) {
    try { return plan(model,params); } catch (error) { return {error:error.message}; }
  }

  function outputOptions(model,params={}) {
    const capability = capabilities(model);
    if (!capability) return {};
    const {quality,outputFormat,background,outputCompression,moderation,n} = params;
    const format = outputFormat || 'png';
    if (quality && !capability.qualities.includes(quality)) throw Error('当前模型不支持所选细节等级。');
    if (!capability.formats.includes(format)) throw Error('当前模型不支持所选输出格式。');
    if (background && !backgrounds.includes(background)) throw Error('背景选项无效。');
    if (background === 'transparent' && !['png','webp','svg'].includes(format)) throw Error('透明背景请选择 PNG、WebP 或 SVG。');
    if (n !== undefined && !inRange(n,1,format === 'svg' ? 1 : 10)) throw Error(format === 'svg' ? 'SVG 每次只支持 1 张。' : '生成张数须为 1 至 10 的整数。');
    if (moderation && !['auto','low'].includes(moderation)) throw Error('内容审核选项无效。');
    const result = {};
    if (outputFormat) result.output_format = outputFormat;
    if (background) result.background = background;
    if (moderation) result.moderation = moderation;
    if (supportsCompression(format) && outputCompression !== undefined) {
      if (!inRange(outputCompression,0,100)) throw Error('输出压缩须为 0 至 100 的整数。');
      result.output_compression = outputCompression;
    }
    if (capability.complexity && params.complexity) {
      if (!complexity.includes(params.complexity)) throw Error('构图复杂度选项无效。');
      result.complexity = params.complexity;
    }
    if (format === 'gif') {
      const {frameCount,frameDuration} = params;
      if (frameCount !== undefined && !inRange(frameCount,2,16)) throw Error('GIF 帧数须为 2 至 16 的整数。');
      if (frameDuration !== undefined && !inRange(frameDuration,20,2000)) throw Error('GIF 每帧时长须为 20 至 2000 毫秒。');
      if (frameCount !== undefined) result.frame_count = frameCount;
      if (frameDuration !== undefined) result.frame_duration_ms = frameDuration;
    }
    if (format === 'svg' && params.svgModel?.trim()) {
      result.svg = {model:params.svgModel.trim()};
      if (params.svgEffort) {
        if (!svgEfforts.includes(params.svgEffort)) throw Error('SVG 绘制推理力度无效。');
        result.svg.reasoning = {effort:params.svgEffort};
      }
    }
    return result;
  }
  return {modelIds,capabilities,plan,preview,outputOptions,mimeTypes,supportsCompression};
})();
