// pdf.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class PdfService {
  private apiUrl = 'http://localhost:8000/api/pdf';

  constructor(private http: HttpClient) { }

  uploadPdf(file: File, useOcr: boolean = true): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    
    return this.http.post(`${this.apiUrl}/upload?use_ocr=${useOcr}`, formData);
  }

  searchPdf(pdfId: string, term: string, caseSensitive: boolean = false): Observable<any> {
    return this.http.post(`${this.apiUrl}/${pdfId}/search`, {
      term,
      case_sensitive: caseSensitive
    });
  }

  getPdfText(pdfId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${pdfId}/text`, {
      responseType: 'blob'
    });
  }

  quickSearch(file: File, term: string): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    
    return this.http.post(`${this.apiUrl}/quick-search?search_term=${term}`, formData);
  }
}