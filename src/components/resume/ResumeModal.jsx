import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Download, Printer, X, ZoomIn, ZoomOut, RotateCcw, FileText } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const RESUME_PDF_URL = '/Resume/Resume_Tanmay_Wankar_FullStack.pdf';
const RESUME_FILENAME = 'Resume_Tanmay_Wankar_FullStack.pdf';

export const ResumeModal = ({ isOpen, onClose, pdfUrl = RESUME_PDF_URL }) => {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(800);
  const [isPrinting, setIsPrinting] = useState(false);

  const scrollContainerRef = useRef(null);
  const pagesContainerRef = useRef(null);
  const printIframeRef = useRef(null);
  const renderTasksRef = useRef([]);

  // Lock body scroll & handle Escape key
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Measure available width inside the modal for crisp responsive PDF sizing
  useEffect(() => {
    if (!isOpen) return;

    const updateWidth = () => {
      if (scrollContainerRef.current) {
        const padding = window.innerWidth < 640 ? 24 : 64;
        const measured = Math.min(scrollContainerRef.current.clientWidth - padding, 860);
        if (measured > 200) {
          setContainerWidth(measured);
        }
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [isOpen]);

  // Load PDF document when modal opens
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    setIsLoading(true);
    setError(null);

    const loadingTask = pdfjsLib.getDocument({ url: pdfUrl });
    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load PDF:', err);
        setError('Unable to render PDF preview in this browser.');
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
      try {
        Promise.resolve(loadingTask?.destroy?.()).catch(() => {});
      } catch {
        // ignore
      }
    };
  }, [isOpen, pdfUrl]);

  // Render all PDF pages to high-DPI canvases
  useEffect(() => {
    if (!isOpen || !pdfDoc || !pagesContainerRef.current) return;

    let cancelled = false;
    const container = pagesContainerRef.current;

    // Cancel any in-flight render tasks
    renderTasksRef.current.forEach((task) => {
      try {
        task.cancel();
      } catch {
        // ignore
      }
    });
    renderTasksRef.current = [];
    container.innerHTML = '';

    const renderPages = async () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        if (cancelled) return;

        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = containerWidth * zoom;
        const scale = targetCssWidth / unscaledViewport.width;
        const viewport = page.getViewport({ scale });

        const pageWrapper = document.createElement('div');
        pageWrapper.className =
          'resume-print-page relative bg-white border-2 border-ink dark:border-white shadow-brutalist dark:shadow-[4px_4px_0px_0px_#002BFF] overflow-hidden';
        pageWrapper.style.width = `${Math.floor(viewport.width)}px`;
        pageWrapper.style.height = `${Math.floor(viewport.height)}px`;

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.style.display = 'block';

        pageWrapper.appendChild(canvas);

        // Build interactive link annotation overlay so PDF links are clickable
        const linkLayer = document.createElement('div');
        linkLayer.className = 'resume-link-layer absolute inset-0 pointer-events-none';
        pageWrapper.appendChild(linkLayer);

        container.appendChild(pageWrapper);

        const renderContext = {
          canvasContext: context,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        };

        const renderTask = page.render(renderContext);
        renderTasksRef.current.push(renderTask);

        try {
          await renderTask.promise;
        } catch (err) {
          if (err?.name !== 'RenderingCancelledException') {
            console.error(`Error rendering page ${pageNum}:`, err);
          }
          continue;
        }

        if (cancelled) return;

        // Render clickable <a> overlays for all Link annotations on this page
        try {
          const annotations = await page.getAnnotations();
          if (cancelled) return;

          annotations
            .filter(
              (annot) =>
                annot.subtype === 'Link' &&
                annot.url &&
                Array.isArray(annot.rect) &&
                annot.rect.length === 4
            )
            .forEach((annot) => {
              const [x1, y1, x2, y2] = annot.rect;
              const p1 = viewport.convertToViewportPoint(x1, y1);
              const p2 = viewport.convertToViewportPoint(x2, y2);
              const left = Math.min(p1[0], p2[0]);
              const top = Math.min(p1[1], p2[1]);
              const width = Math.abs(p2[0] - p1[0]);
              const height = Math.abs(p2[1] - p1[1]);

              const link = document.createElement('a');
              link.href = annot.url;
              if (!annot.url.startsWith('mailto:')) {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
              }
              link.title = annot.url;
              link.setAttribute('aria-label', annot.url);
              link.className =
                'pointer-events-auto absolute block transition-colors hover:bg-cobalt/15 hover:outline hover:outline-1 hover:outline-cobalt/60 rounded-[1px]';
              link.style.left = `${left}px`;
              link.style.top = `${top}px`;
              link.style.width = `${width}px`;
              link.style.height = `${height}px`;
              link.style.cursor = 'pointer';

              linkLayer.appendChild(link);
            });
        } catch (err) {
          console.error(`Error loading annotations on page ${pageNum}:`, err);
        }
      }
    };

    renderPages();

    return () => {
      cancelled = true;
      renderTasksRef.current.forEach((task) => {
        try {
          task.cancel();
        } catch {
          // ignore
        }
      });
      renderTasksRef.current = [];
    };
  }, [isOpen, pdfDoc, containerWidth, zoom]);

  // Print handler: uses hidden same-origin PDF iframe on desktop, falls back to window.print() on touch devices
  const handlePrint = useCallback(() => {
    const isTouchDevice =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(pointer: fine)').matches;

    if (isTouchDevice) {
      window.print();
      return;
    }

    setIsPrinting(true);

    // Clean up any previous print iframe
    if (printIframeRef.current && document.body.contains(printIframeRef.current)) {
      document.body.removeChild(printIframeRef.current);
      printIframeRef.current = null;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = pdfUrl;

    iframe.onload = () => {
      setIsPrinting(false);
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        window.print();
      }
    };

    iframe.onerror = () => {
      setIsPrinting(false);
      window.print();
    };

    document.body.appendChild(iframe);
    printIframeRef.current = iframe;
  }, [pdfUrl]);

  // Cleanup hidden print iframe on unmount
  useEffect(() => {
    return () => {
      if (printIframeRef.current && document.body.contains(printIframeRef.current)) {
        document.body.removeChild(printIframeRef.current);
        printIframeRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  return (
    <div
      className="resume-modal-root fixed inset-0 z-[9990] flex flex-col bg-paper/95 dark:bg-charcoal/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Resume PDF Viewer"
    >
      {/* Top Editorial Brutalist Toolbar */}
      <div className="resume-modal-toolbar shrink-0 border-b-2 border-ink dark:border-white bg-white dark:bg-charcoalCard px-4 sm:px-8 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Left: Document Stamp */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 bg-cobalt text-white border-2 border-ink dark:border-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="font-mono text-xs sm:text-sm font-bold uppercase tracking-wider text-ink dark:text-white truncate">
                RESUME // TANMAY WANKAR
              </div>
              <div className="font-mono text-[10px] text-subtle dark:text-neutral-400 uppercase tracking-widest">
                {isLoading
                  ? 'LOADING DOCUMENT...'
                  : error
                    ? 'PREVIEW UNAVAILABLE'
                    : `${numPages} ${numPages === 1 ? 'PAGE' : 'PAGES'} • PDF`}
              </div>
            </div>
          </div>

          {/* Right: Zoom + Print + Download + Close */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Zoom Controls (Desktop / Tablet) */}
            <div className="hidden md:inline-flex items-center border-2 border-ink dark:border-white bg-white dark:bg-charcoal">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                aria-label="Zoom out"
                data-cursor="morph"
                className="p-2 text-ink dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors border-r-2 border-ink dark:border-white"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                data-cursor="morph"
                className="px-2.5 py-1.5 font-mono text-[11px] font-bold text-ink dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors flex items-center gap-1"
                title="Reset zoom to fit"
              >
                {Math.round(zoom * 100)}%
                {zoom !== 1 && <RotateCcw className="w-3 h-3 opacity-70" />}
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
                aria-label="Zoom in"
                data-cursor="morph"
                className="p-2 text-ink dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors border-l-2 border-ink dark:border-white"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              data-cursor="morph"
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-white dark:bg-charcoal text-ink dark:text-white border-2 border-ink dark:border-white font-mono text-xs font-bold uppercase tracking-wider shadow-[3px_3px_0px_0px_#000000] dark:shadow-[3px_3px_0px_0px_#002BFF] transition-all hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isPrinting ? 'PREPARING...' : 'PRINT'}</span>
            </button>

            {/* Download Button */}
            <a
              href={pdfUrl}
              download={RESUME_FILENAME}
              data-cursor="morph"
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-cobalt text-white border-2 border-cobalt font-mono text-xs font-bold uppercase tracking-wider shadow-[3px_3px_0px_0px_#000000] dark:shadow-[3px_3px_0px_0px_#FFFFFF] transition-all hover:bg-black hover:border-black dark:hover:bg-white dark:hover:border-white dark:hover:text-black active:translate-x-[1px] active:translate-y-[1px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>DOWNLOAD</span>
            </a>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close resume viewer"
              data-cursor="morph"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-charcoal text-ink dark:text-white border-2 border-ink dark:border-white font-mono text-xs font-bold uppercase tracking-wider transition-colors hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">CLOSE</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable PDF Viewport */}
      <div
        ref={scrollContainerRef}
        data-lenis-prevent
        data-native-cursor="true"
        onClick={(e) => {
          if (e.target === scrollContainerRef.current) {
            onClose();
          }
        }}
        className="resume-modal-scroll flex-1 overflow-y-auto overflow-x-auto px-3 sm:px-8 py-6 sm:py-10 bg-neutral-100/80 dark:bg-[#0d0d0d]"
      >
        <div className="min-h-full flex flex-col items-center">
          {isLoading && (
            <div className="my-auto py-16 flex flex-col items-center gap-3 text-center">
              <div className="w-10 h-10 border-2 border-ink dark:border-white border-t-cobalt dark:border-t-cobaltAccent animate-spin" />
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-ink dark:text-white">
                RENDERING RESUME PDF...
              </span>
            </div>
          )}

          {error && (
            <div className="my-auto max-w-md border-2 border-ink dark:border-white bg-white dark:bg-charcoalCard p-6 shadow-brutalist dark:shadow-[4px_4px_0px_0px_#002BFF] text-center">
              <p className="font-mono text-xs uppercase tracking-wider text-ink dark:text-white font-bold mb-4">
                {error}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-cobalt text-white border-2 border-cobalt font-mono text-xs font-bold uppercase tracking-wider"
                >
                  OPEN PDF DIRECTLY
                </a>
                <a
                  href={pdfUrl}
                  download={RESUME_FILENAME}
                  className="px-4 py-2 bg-white dark:bg-charcoal text-ink dark:text-white border-2 border-ink dark:border-white font-mono text-xs font-bold uppercase tracking-wider"
                >
                  DOWNLOAD PDF
                </a>
              </div>
            </div>
          )}

          {/* Rendered PDF Pages Container */}
          <div
            ref={pagesContainerRef}
            className={`resume-print-area flex flex-col items-center gap-6 ${
              isLoading || error ? 'hidden' : ''
            }`}
          />
        </div>
      </div>
    </div>
  );
};

export default ResumeModal;
