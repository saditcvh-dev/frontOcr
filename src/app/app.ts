import { HttpClient, HttpEventType } from '@angular/common/http';
import { Component, signal } from '@angular/core';
// import { RouterOutlet } from '@angular/router';
import { NgxSpinnerService } from "ngx-spinner";
import Swal from 'sweetalert2';
import { NgxSpinnerModule } from "ngx-spinner";
import { CommonModule } from '@angular/common';
import { PdfService } from './pdf-ocr.service';


@Component({
  selector: 'app-root',
  imports: [ NgxSpinnerModule,CommonModule],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  selectedFile: File | null = null;
  uploadResult: any = null;

  constructor(private pdfService: PdfService) {}

  onFileSelected(event: any): void {
    this.selectedFile = event.target.files[0];
  }

  uploadFile(): void {
    if (this.selectedFile) {
      this.pdfService.uploadPdf(this.selectedFile, true)
        .subscribe({
          next: (result) => {
            this.uploadResult = result;
            console.log('PDF procesado:', result);
          },
          error: (error) => {
            console.error('Error:', error);
          }
        });
    }
  }
}