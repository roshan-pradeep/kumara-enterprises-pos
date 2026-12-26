import html2canvas from "html2canvas";

export const isAndroid = () => /Android/i.test(navigator.userAgent || "");

/**
 * HTML element එකක් PNG base64 කරලා RawBT app එක හරහා Bluetooth print කරනවා.
 * (සිංහල අකුරු සහ barcode bars කිසිම අවුලක් නැතුව print වෙන්නේ මේ විදිහටයි)
 */
export const printHtmlElementViaRawBt = async (element, paperWidthPx = 576) => {
  // 58mm printer = 384px, 80mm printer = 576px
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    width: element.scrollWidth,
    windowWidth: paperWidthPx,
  });

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");

  // RawBT intent call
  window.location.href = `intent:base64,${base64}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
};