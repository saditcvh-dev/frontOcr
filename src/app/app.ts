import { Component, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
import {
  PdfService,
  PDFUploadResponse,
  SearchResponse,
  PDFInfo,
  PDFListItem,
  SearchResult,
  GlobalSearchResponse,
  DocumentMatch
} from './pdf-ocr.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-root',
  imports: [NgxSpinnerModule, CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit, OnDestroy {
  // Estados para diferentes secciones
  activeTab: 'upload' | 'search' | 'quick' | 'global' = 'upload';

  
  // Modificado por: Nico
  // Cambio: Agregada variable para controlar generación de PDF searchable
  // Motivo: Permitir al usuario seleccionar entre extracción simple o PDF mejorado
  generateSearchablePdf: boolean = false;

  // Variables para subida
  selectedFile: File | null = null;
  useOcr: boolean = true;
  uploadResult: PDFUploadResponse | null = null;

  // Variables para búsqueda individual
  pdfsList: PDFListItem[] = [];
  selectedPdfId: string = '';
  searchTerm: string = '';
  caseSensitive: boolean = false;
  searchResults: SearchResponse | null = null;
  selectedPdfInfo: PDFInfo | null = null;

  // Variables para búsqueda rápida
  quickSearchFile: File | null = null;
  quickSearchTerm: string = '';
  quickSearchResults: SearchResponse | null = null;
  quickUseOcr: boolean = true;

  // Variables para búsqueda global
  globalSearchTerm: string = '';
  globalCaseSensitive: boolean = false;
  globalSearchResults: GlobalSearchResponse | null = null;

  // Variables para visualización
  pdfTextContent: string = '';
  showTextModal: boolean = false;

  // Signals para indicadores específicos por operación
  isUploading = signal(false);
  isSearching = signal(false);
  isQuickSearching = signal(false);
  isGlobalSearching = signal(false);
  loadingMessage = signal('Procesando...');

  // Computed properties para estadísticas
  completedPdfsCount = computed(() => {
    return this.pdfsList.filter(p => p.status === 'completed').length;
  });

  processingPdfsCount = computed(() => {
    return this.pdfsList.filter(p => p.status === 'processing').length;
  });

  pendingPdfsCount = computed(() => {
    return this.pdfsList.filter(p => p.status === 'pending').length;
  });

  withOcrCount = computed(() => {
    return this.pdfsList.filter(p => p.used_ocr).length;
  });

  withoutOcrCount = computed(() => {
    return this.pdfsList.filter(p => p.used_ocr === false).length;
  });

  selectedPdfFilename = computed(() => {
    if (!this.selectedPdfId) return '';
    const pdf = this.pdfsList.find(p => p.id === this.selectedPdfId);
    return pdf ? pdf.filename : '';
  });

  // Estado de procesos recientes
  recentUploads: Array<{
    id: string;
    filename: string;
    status: 'uploading' | 'processing' | 'completed' | 'failed';
    progress: number;
    timestamp: Date;
    // Modificado por: Nico
    notes?: string;
  }> = [];

  // Polling para actualizar la lista automáticamente
  pollIntervalMs: number = 3000; // 3 segundos (más rápido)
  private pollTimer: any = null;

  constructor(
    private pdfService: PdfService,
    private spinner: NgxSpinnerService
  ) { }

  ngOnInit() {
    this.loadPdfsList();
    this.startPolling();
  }

  startPolling(): void {
    this.pollTimer = setInterval(() => {
      try {
        this.loadPdfsList();
        this.updateRecentUploadsStatus();
      } catch (e) {
        console.error('Error en polling de lista de PDFs:', e);
      }
    }, this.pollIntervalMs);
  }

  updateRecentUploadsStatus(): void {
    this.recentUploads.forEach(upload => {
      const matchingPdf = this.pdfsList.find(p => p.id === upload.id);
      if (matchingPdf) {
        upload.status = matchingPdf.status as any;
        upload.progress = matchingPdf.progress || 0;
      }
    });

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    this.recentUploads = this.recentUploads.filter(upload =>
      upload.status !== 'completed' || upload.timestamp > fiveMinutesAgo
    );
  }

  ngOnDestroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  // ========== FUNCIONES PARA SUBIDA ==========
  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file && file.type === 'application/pdf') {
      this.selectedFile = file;

      const uploadId = `upload-${Date.now()}`;
      this.recentUploads.unshift({
        id: uploadId,
        filename: file.name,
        status: 'uploading',
        progress: 0,
        timestamp: new Date()
      });

      Swal.fire({
        icon: 'info',
        title: 'Archivo seleccionado',
        text: 'Haz clic en "Subir y procesar PDF" para continuar',
        timer: 2000,
        showConfirmButton: false
      });
    } else {
      Swal.fire('Error', 'Por favor selecciona un archivo PDF válido', 'error');
      this.selectedFile = null;
    }
  }

  uploadFile(): void {
    if (this.selectedFile) {
      this.isUploading.set(true);
      this.loadingMessage.set('Subiendo y procesando PDF...');

      const currentUpload = this.recentUploads.find(u => u.filename === this.selectedFile?.name);
      if (currentUpload) {
        currentUpload.status = 'processing';
        currentUpload.progress = 30;
      }

      // Modificado por: Nico
      // Cambio: Agregado parámetro generateSearchablePdf al método uploadPdf
      // Motivo: Pasar la opción de generación de PDF searchable al backend
      this.pdfService.uploadPdf(this.selectedFile, this.useOcr, this.generateSearchablePdf)
        .subscribe({
          next: (result) => {
            this.uploadResult = result;
            this.selectedFile = null;

            if (currentUpload) {
              currentUpload.id = result.id;
              currentUpload.status = 'processing';
              currentUpload.progress = 70;

              // Modificado por: Nico
              // Cambio: Agregar información específica para PDFs searchable
              // Motivo: Mostrar mensajes diferenciados según el tipo de procesamiento
              if (result.generate_searchable_pdf) {
                currentUpload.notes = 'Generando PDF searchable con OCRmyPDF...';
              }
            }

            // Modificado por: Nico
            // Cambio: Mensaje personalizado según el tipo de procesamiento
            // Motivo: Informar claramente al usuario qué tipo de procesamiento se está realizando
            let successMessage = 'El PDF está siendo procesado. El estado se actualizará automáticamente.';

            if (result.generate_searchable_pdf) {
              successMessage = 'PDF encolado para procesamiento con OCRmyPDF. Se generará una versión searchable con texto incrustado.';
            } else if (this.useOcr) {
              successMessage = 'PDF encolado para extracción de texto con OCR. El estado se actualizará automáticamente.';
            }

            Swal.fire({
              icon: 'success',
              title: 'Archivo subido',
              text: successMessage,
              timer: 3000,
              showConfirmButton: false
            });

            this.loadPdfsList();
            this.isUploading.set(false);
          },
          error: (error) => {
            if (currentUpload) {
              currentUpload.status = 'failed';
              currentUpload.progress = 0;
            }

            Swal.fire('Error', error.error?.detail || 'Error al subir el PDF', 'error');
            this.isUploading.set(false);
          }
        });
    }
  }

  // ========== FUNCIONES PARA BÚSQUEDA INDIVIDUAL ==========
  loadPdfsList(): void {
    this.pdfService.listPdfs()
      .subscribe({
        next: (result) => {
          const updatedList = (result.pdfs || []).map(p => ({
            id: p.id,
            filename: p.filename,
            pages: (p as any).pages ?? null,
            size: (p as any).size_bytes ?? (p as any).size ?? ((p as any).size_mb ? Math.round((p as any).size_mb * 1024 * 1024) : 0),
            status: (p as any).status ?? 'pending',
            progress: this.calculateProgress(p as any),
            task_id: (p as any).task_id,
            upload_time: (p as any).upload_time,
            created_at: (p as any).created_at,
            completed_at: (p as any).completed_at,
            extracted_text_path: (p as any).extracted_text_path,
            used_ocr: (p as any).used_ocr ?? false,
            error: (p as any).error
          } as PDFListItem));

          this.pdfsList = updatedList;

          this.recentUploads.forEach(upload => {
            const matchingPdf = updatedList.find(p => p.filename === upload.filename);
            if (matchingPdf && matchingPdf.status === 'completed') {
              upload.status = 'completed';
              upload.progress = 100;
              upload.id = matchingPdf.id;
            }
          });
        },
        error: (error) => {
          console.error('Error cargando lista de PDFs:', error);
        }
      });
  }

  calculateProgress(pdf: any): number {
    if (pdf.status === 'completed') return 100;
    if (pdf.status === 'processing') return pdf.progress || 50;
    if (pdf.status === 'pending') return pdf.progress || 10;
    if (pdf.status === 'failed') return 0;
    return 0;
  }

  onPdfSelect(pdfId: string): void {
    this.selectedPdfId = pdfId;
    this.loadPdfInfo(pdfId);
  }

  loadPdfInfo(pdfId: string): void {
    this.pdfService.getPdfInfo(pdfId)
      .subscribe({
        next: (info) => {
          this.selectedPdfInfo = info;
        },
        error: (error) => {
          console.error('Error cargando información del PDF:', error);
        }
      });
  }

  searchInPdf(): void {
    if (!this.selectedPdfId || !this.searchTerm.trim()) {
      Swal.fire('Advertencia', 'Selecciona un PDF y escribe un término de búsqueda', 'warning');
      return;
    }

    this.isSearching.set(true);

    const selectedPdf = this.pdfsList.find(p => p.id === this.selectedPdfId);
    if (selectedPdf?.status !== 'completed') {
      Swal.fire({
        icon: 'warning',
        title: 'PDF en proceso',
        html: `El PDF "<b>${selectedPdf?.filename}</b>" aún está siendo procesado.<br>
               La búsqueda solo está disponible para documentos completados.`,
        showCancelButton: true,
        confirmButtonText: 'Esperar y continuar',
        cancelButtonText: 'Cancelar'
      }).then((result) => {
        if (result.isConfirmed) {
          setTimeout(() => this.executeSearch(), 2000);
        } else {
          this.isSearching.set(false);
        }
      });
    } else {
      this.executeSearch();
    }
  }

  executeSearch(): void {
    this.pdfService.searchPdf(this.selectedPdfId, this.searchTerm, this.caseSensitive)
      .subscribe({
        next: (results) => {
          this.searchResults = results;
          if (results.total_matches === 0) {
            Swal.fire('Información', 'No se encontraron coincidencias', 'info');
          }
          this.isSearching.set(false);
        },
        error: (error) => {
          Swal.fire('Error', error.error?.detail || 'Error en la búsqueda', 'error');
          this.isSearching.set(false);
        }
      });
  }

  downloadText(pdfId: string): void {
    const pdf = this.pdfsList.find(p => p.id === pdfId);
    if (pdf?.status !== 'completed') {
      Swal.fire('Error', 'El PDF aún no ha terminado de procesarse', 'error');
      return;
    }

    this.pdfService.getPdfText(pdfId)
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${pdf.filename}_texto.txt`;
          a.click();
          window.URL.revokeObjectURL(url);
          Swal.fire('Éxito', 'Texto descargado correctamente', 'success');
        },
        error: (error) => {
          Swal.fire('Error', 'No se pudo descargar el texto', 'error');
        }
      });
  }

  viewText(pdfId: string): void {
    const pdf = this.pdfsList.find(p => p.id === pdfId);
    if (pdf?.status !== 'completed') {
      Swal.fire('Error', 'El PDF aún no ha terminado de procesarse', 'error');
      return;
    }

    this.pdfService.getPdfText(pdfId)
      .subscribe({
        next: (blob) => {
          const reader = new FileReader();
          reader.onload = () => {
            this.pdfTextContent = reader.result as string;
            this.showTextModal = true;
          };
          reader.readAsText(blob);
        },
        error: (error) => {
          Swal.fire('Error', 'No se pudo cargar el texto', 'error');
        }
      });
  }

  deletePdf(pdfId: string, filename: string): void {
    Swal.fire({
      title: '¿Eliminar PDF?',
      html: `¿Estás seguro de eliminar <b>"${filename}"</b>?<br>
             <small class="text-gray-500">Esta acción no se puede deshacer.</small>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.pdfService.deletePdf(pdfId)
          .subscribe({
            next: () => {
              this.loadPdfsList();
              if (this.selectedPdfId === pdfId) {
                this.selectedPdfId = '';
                this.selectedPdfInfo = null;
                this.searchResults = null;
              }
              this.recentUploads = this.recentUploads.filter(u => u.id !== pdfId);
              Swal.fire('Eliminado', 'PDF eliminado correctamente', 'success');
            },
            error: (error) => {
              Swal.fire('Error', error.error?.detail || 'Error al eliminar', 'error');
            }
          });
      }
    });
  }

  // ========== FUNCIONES PARA BÚSQUEDA RÁPIDA ==========
  onQuickFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file && file.type === 'application/pdf') {
      this.quickSearchFile = file;
      Swal.fire({
        icon: 'info',
        title: 'PDF cargado',
        text: 'Ahora ingresa el término de búsqueda',
        timer: 2000,
        showConfirmButton: false
      });
    } else {
      Swal.fire('Error', 'Por favor selecciona un archivo PDF válido', 'error');
      this.quickSearchFile = null;
    }
  }

  quickSearch(): void {
    if (!this.quickSearchFile || !this.quickSearchTerm.trim()) {
      Swal.fire('Advertencia', 'Selecciona un archivo y escribe un término de búsqueda', 'warning');
      return;
    }

    this.isQuickSearching.set(true);

    this.pdfService.quickSearch(this.quickSearchFile, this.quickSearchTerm, this.quickUseOcr)
      .subscribe({
        next: (results) => {
          this.quickSearchResults = results;
          if (results.total_matches === 0) {
            Swal.fire('Información', 'No se encontraron coincidencias', 'info');
          }
          this.isQuickSearching.set(false);
        },
        error: (error) => {
          Swal.fire('Error', error.error?.detail || 'Error en la búsqueda', 'error');
          this.isQuickSearching.set(false);
        }
      });
  }

  // ========== FUNCIONALIDAD: BÚSQUEDA GLOBAL ==========
  performGlobalSearch(): void {
    if (!this.globalSearchTerm.trim()) {
      Swal.fire('Advertencia', 'Escribe un término de búsqueda', 'warning');
      return;
    }

    const completedPdfs = this.pdfsList.filter(p => p.status === 'completed');
    if (completedPdfs.length === 0) {
      Swal.fire('Advertencia', 'No hay PDFs procesados para buscar', 'warning');
      return;
    }

    this.isGlobalSearching.set(true);

    this.pdfService.globalSearch(
      this.globalSearchTerm,
      this.globalCaseSensitive,
      100,
      100
    ).subscribe({
      next: (response) => {
        this.globalSearchResults = response;
        if (response.total_matches === 0) {
          Swal.fire('Información', 'No se encontraron coincidencias en ningún documento', 'info');
        }
        this.isGlobalSearching.set(false);
      },
      error: (error) => {
        Swal.fire('Error', error.error?.detail || 'Error en la búsqueda global', 'error');
        this.isGlobalSearching.set(false);
      }
    });
  }

  goToDocumentSearch(pdfId: string, filename: string = ''): void {
    this.selectedPdfId = pdfId;
    this.searchTerm = this.globalSearchTerm;
    this.caseSensitive = this.globalCaseSensitive;
    this.activeTab = 'search';
    this.onPdfSelect(pdfId);

    Swal.fire({
      icon: 'success',
      title: 'Abriendo documento',
      html: `Ahora estás viendo <b>"${filename || pdfId}"</b><br>
             con el término <b>"${this.globalSearchTerm}"</b>`,
      timer: 2000,
      showConfirmButton: false
    });
  }

  // ========== FUNCIONES DE UTILIDAD ==========
  formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  formatDate(dateString: string | Date | undefined): string {
    if (!dateString) return 'Fecha no disponible';
    try {
      const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
      if (isNaN(date.getTime())) {
        return 'Fecha inválida';
      }
      return date.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      return 'Fecha inválida';
    }
  }

  closeTextModal(): void {
    this.showTextModal = false;
    this.pdfTextContent = '';
  }

  // Helper para verificar estado de proceso
  getProcessingStatus(): string {
    const processing = this.pdfsList.filter(p => p.status === 'processing').length;
    const pending = this.pdfsList.filter(p => p.status === 'pending').length;

    if (processing > 0) return `${processing} en proceso`;
    if (pending > 0) return `${pending} en cola`;
    return 'Todos completados';
  }

  // Propiedades computadas adicionales
  get textContentLength(): number {
    return this.pdfTextContent ? this.pdfTextContent.length : 0;
  }

  get textContentLines(): number {
    return this.pdfTextContent ? this.pdfTextContent.split('\n').length : 0;
  }

  get totalPdfsCount(): number {
    return this.pdfsList.length;
  }
}