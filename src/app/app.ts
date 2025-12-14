import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
import { PdfService, 
  PDFUploadResponse, 
  SearchResponse, 
  PDFInfo, 
  PDFListItem,
  SearchResult 
} from './pdf-ocr.service';
import Swal from 'sweetalert2';
import { provideAnimations } from '@angular/platform-browser/animations';

@Component({
  selector: 'app-root',
  imports: [ NgxSpinnerModule,CommonModule,FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',

})
export class App {
  // Estados para diferentes secciones
  activeTab: 'upload' | 'search' | 'quick' | 'list' = 'upload';
  
  // Variables para subida
  selectedFile: File | null = null;
  useOcr: boolean = true;
  uploadResult: PDFUploadResponse | null = null;
  
  // Variables para búsqueda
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
  
  // Variables para visualización
  pdfTextContent: string = '';
  showTextModal: boolean = false;

  // Signals para indicadores
  isProcessing = signal(false);
  loadingMessage = signal('Procesando...');

  constructor(
    private pdfService: PdfService,
    private spinner: NgxSpinnerService
  ) {}

  ngOnInit() {
    this.loadPdfsList();
  }

  // ========== FUNCIONES PARA SUBIDA ==========
  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file && file.type === 'application/pdf') {
      this.selectedFile = file;
    } else {
      Swal.fire('Error', 'Por favor selecciona un archivo PDF válido', 'error');
      this.selectedFile = null;
    }
  }

  uploadFile(): void {
    if (this.selectedFile) {
      this.isProcessing.set(true);
      this.loadingMessage.set('Subiendo y procesando PDF...');
      this.spinner.show();

      this.pdfService.uploadPdf(this.selectedFile, this.useOcr)
        .subscribe({
          next: (result) => {
            this.uploadResult = result;
            this.selectedFile = null;
            this.loadPdfsList();
            Swal.fire('Éxito', result.message, 'success');
            this.isProcessing.set(false);
            this.spinner.hide();
          },
          error: (error) => {
            Swal.fire('Error', error.error?.detail || 'Error al subir el PDF', 'error');
            this.isProcessing.set(false);
            this.spinner.hide();
          }
        });
    }
  }

  // ========== FUNCIONES PARA BÚSQUEDA ==========
  loadPdfsList(): void {
    this.isProcessing.set(true);
    this.loadingMessage.set('Cargando lista de PDFs...');
    
    this.pdfService.listPdfs()
      .subscribe({
        next: (result) => {
          this.pdfsList = result.pdfs;
          this.isProcessing.set(false);
        },
        error: (error) => {
          console.error('Error cargando lista de PDFs:', error);
          this.isProcessing.set(false);
        }
      });
  }

  onPdfSelect(pdfId: string): void {
    this.selectedPdfId = pdfId;
    this.loadPdfInfo(pdfId);
  }

  loadPdfInfo(pdfId: string): void {
    this.isProcessing.set(true);
    this.loadingMessage.set('Cargando información del PDF...');
    
    this.pdfService.getPdfInfo(pdfId)
      .subscribe({
        next: (info) => {
          this.selectedPdfInfo = info;
          this.isProcessing.set(false);
        },
        error: (error) => {
          console.error('Error cargando información del PDF:', error);
          this.isProcessing.set(false);
        }
      });
  }

  searchInPdf(): void {
    if (!this.selectedPdfId || !this.searchTerm.trim()) {
      Swal.fire('Advertencia', 'Selecciona un PDF y escribe un término de búsqueda', 'warning');
      return;
    }

    this.isProcessing.set(true);
    this.loadingMessage.set('Buscando en el PDF...');
    this.spinner.show();

    this.pdfService.searchPdf(this.selectedPdfId, this.searchTerm, this.caseSensitive)
      .subscribe({
        next: (results) => {
          this.searchResults = results;
          if (results.total_matches === 0) {
            Swal.fire('Información', 'No se encontraron coincidencias', 'info');
          }
          this.isProcessing.set(false);
          this.spinner.hide();
        },
        error: (error) => {
          Swal.fire('Error', error.error?.detail || 'Error en la búsqueda', 'error');
          this.isProcessing.set(false);
          this.spinner.hide();
        }
      });
  }

  downloadText(pdfId: string): void {
    this.isProcessing.set(true);
    this.loadingMessage.set('Descargando texto...');
    
    this.pdfService.getPdfText(pdfId)
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${pdfId}_texto.txt`;
          a.click();
          window.URL.revokeObjectURL(url);
          this.isProcessing.set(false);
        },
        error: (error) => {
          Swal.fire('Error', 'No se pudo descargar el texto', 'error');
          this.isProcessing.set(false);
        }
      });
  }

  viewText(pdfId: string): void {
    this.isProcessing.set(true);
    this.loadingMessage.set('Cargando texto...');
    this.spinner.show();

    this.pdfService.getPdfText(pdfId)
      .subscribe({
        next: (blob) => {
          const reader = new FileReader();
          reader.onload = () => {
            this.pdfTextContent = reader.result as string;
            this.showTextModal = true;
            this.isProcessing.set(false);
            this.spinner.hide();
          };
          reader.readAsText(blob);
        },
        error: (error) => {
          Swal.fire('Error', 'No se pudo cargar el texto', 'error');
          this.isProcessing.set(false);
          this.spinner.hide();
        }
      });
  }

  deletePdf(pdfId: string, filename: string): void {
    Swal.fire({
      title: '¿Eliminar PDF?',
      text: `¿Estás seguro de eliminar "${filename}"?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.isProcessing.set(true);
        this.loadingMessage.set('Eliminando PDF...');
        
        this.pdfService.deletePdf(pdfId)
          .subscribe({
            next: () => {
              this.loadPdfsList();
              if (this.selectedPdfId === pdfId) {
                this.selectedPdfId = '';
                this.selectedPdfInfo = null;
                this.searchResults = null;
              }
              Swal.fire('Eliminado', 'PDF eliminado correctamente', 'success');
              this.isProcessing.set(false);
            },
            error: (error) => {
              Swal.fire('Error', error.error?.detail || 'Error al eliminar', 'error');
              this.isProcessing.set(false);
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

    this.isProcessing.set(true);
    this.loadingMessage.set('Realizando búsqueda rápida...');
    this.spinner.show();

    this.pdfService.quickSearch(this.quickSearchFile, this.quickSearchTerm, this.quickUseOcr)
      .subscribe({
        next: (results) => {
          this.quickSearchResults = results;
          if (results.total_matches === 0) {
            Swal.fire('Información', 'No se encontraron coincidencias', 'info');
          }
          this.isProcessing.set(false);
          this.spinner.hide();
        },
        error: (error) => {
          Swal.fire('Error', error.error?.detail || 'Error en la búsqueda', 'error');
          this.isProcessing.set(false);
          this.spinner.hide();
        }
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

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  closeTextModal(): void {
    this.showTextModal = false;
    this.pdfTextContent = '';
  }
}