import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface PDFUploadResponse {
  id: string;
  filename: string;
  size: number;
  pages: number;
  extracted_text_path: string;
  message: string;
}

export interface SearchRequest {
  term: string;
  case_sensitive: boolean;
}

export interface SearchResult {
  page: number;
  line: number;
  position: number;
  context: string;
}

export interface SearchResponse {
  term: string;
  total_matches: number;
  results: SearchResult[];
  pdf_id: string;
  execution_time: number;
}

export interface PDFInfo {
  id: string;
  filename: string;
  upload_date: Date;
  size: number;
  pages: number;
  has_text: boolean;
  text_file_size: number | null;
}

export interface PDFListItem {
  id: string;
  filename: string;
  pages: number;
  size: number;
}

@Injectable({
  providedIn: 'root'
})
export class PdfService {
  private apiUrl = 'http://localhost:8000/api/pdf';

  constructor(private http: HttpClient) { }

  uploadPdf(file: File, useOcr: boolean = true): Observable<PDFUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    
    return this.http.post<PDFUploadResponse>(
      `${this.apiUrl}/upload?use_ocr=${useOcr}`, 
      formData
    );
  }

  searchPdf(pdfId: string, term: string, caseSensitive: boolean = false): Observable<SearchResponse> {
    return this.http.post<SearchResponse>(
      `${this.apiUrl}/${pdfId}/search`, 
      { term, case_sensitive: caseSensitive }
    );
  }

  getPdfText(pdfId: string): Observable<Blob> {
    return this.http.get(
      `${this.apiUrl}/${pdfId}/text`, 
      { responseType: 'blob' }
    );
  }

  quickSearch(file: File, term: string, useOcr: boolean = true): Observable<SearchResponse> {
    const formData = new FormData();
    formData.append('file', file);
    
    return this.http.post<SearchResponse>(
      `${this.apiUrl}/quick-search?search_term=${term}&use_ocr=${useOcr}`, 
      formData
    );
  }

  getPdfInfo(pdfId: string): Observable<PDFInfo> {
    return this.http.get<PDFInfo>(`${this.apiUrl}/${pdfId}/info`);
  }

  listPdfs(): Observable<{ count: number; pdfs: PDFListItem[] }> {
    return this.http.get<{ count: number; pdfs: PDFListItem[] }>(`${this.apiUrl}/list`);
  }

  deletePdf(pdfId: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${pdfId}`);
  }
}