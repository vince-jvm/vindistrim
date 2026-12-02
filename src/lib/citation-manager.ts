/**
 * Academic AI - Citation Manager Service
 * Handles citation formatting in multiple styles (APA, Harvard, MLA, Chicago)
 */

import { supabase } from './supabase';

export type CitationFormat = 'APA' | 'Harvard' | 'MLA' | 'Chicago';

export interface Source {
  id: string;
  title: string;
  authors: string[];
  publicationYear?: number;
  url?: string;
  doi?: string;
  isbn?: string;
  publisher?: string;
  journal?: string;
  volume?: number;
  issue?: number;
  pages?: string;
  accessDate?: Date;
}

export interface FormattedCitation {
  inText: string;
  fullCitation: string;
  format: CitationFormat;
}

export class CitationManager {
  /**
   * Generate formatted citation in specified style
   */
  formatCitation(source: Source, format: CitationFormat): FormattedCitation {
    const inText = this.getInTextCitation(source, format);
    const fullCitation = this.getFullCitation(source, format);

    return {
      inText,
      fullCitation,
      format,
    };
  }

  /**
   * Generate in-text citation
   */
  private getInTextCitation(source: Source, format: CitationFormat): string {
    const authors = source.authors.slice(0, 3);
    const firstAuthor = authors[0]?.split(' ').pop() || 'Author';
    const et = authors.length > 1 ? ' et al' : '';
    const year = source.publicationYear || new Date().getFullYear();

    switch (format) {
      case 'APA':
      case 'Harvard':
        return `(${firstAuthor}${et}, ${year})`;

      case 'MLA':
        return `(${firstAuthor}${et})`;

      case 'Chicago':
        return `${firstAuthor}${et}`;

      default:
        return `(${firstAuthor}${et}, ${year})`;
    }
  }

  /**
   * Generate full citation in specified style
   */
  private getFullCitation(source: Source, format: CitationFormat): string {
    switch (format) {
      case 'APA':
        return this.formatAPA(source);

      case 'Harvard':
        return this.formatHarvard(source);

      case 'MLA':
        return this.formatMLA(source);

      case 'Chicago':
        return this.formatChicago(source);

      default:
        return this.formatAPA(source);
    }
  }

  /**
   * Format citation in APA style
   * Authors (Year). Title. Publisher/Journal, Volume(Issue), Pages. DOI
   */
  private formatAPA(source: Source): string {
    const authors = this.formatAuthors(source.authors, 'APA');
    const year = source.publicationYear || new Date().getFullYear();
    const title = source.title;

    let citation = `${authors} (${year}). ${title}.`;

    if (source.journal) {
      citation += ` ${source.journal}`;
      if (source.volume) {
        citation += `, ${source.volume}`;
        if (source.issue) {
          citation += `(${source.issue})`;
        }
      }
      if (source.pages) {
        citation += `, ${source.pages}`;
      }
      citation += '.';
    } else if (source.publisher) {
      citation += ` ${source.publisher}.`;
    }

    if (source.doi) {
      citation += ` https://doi.org/${source.doi}`;
    } else if (source.url) {
      citation += ` Retrieved from ${source.url}`;
    }

    return citation;
  }

  /**
   * Format citation in Harvard style
   * Authors, Year. Title. Publisher/Journal, Volume(Issue), pp. Pages.
   */
  private formatHarvard(source: Source): string {
    const authors = this.formatAuthors(source.authors, 'Harvard');
    const year = source.publicationYear || new Date().getFullYear();
    const title = source.title;

    let citation = `${authors}, ${year}. ${title}.`;

    if (source.journal) {
      citation += ` ${source.journal}`;
      if (source.volume) {
        citation += `, ${source.volume}`;
        if (source.issue) {
          citation += `(${source.issue})`;
        }
      }
      if (source.pages) {
        citation += `, pp. ${source.pages}`;
      }
      citation += '.';
    } else if (source.publisher) {
      citation += ` ${source.publisher}.`;
    }

    if (source.doi) {
      citation += ` Available at: https://doi.org/${source.doi}`;
    } else if (source.url) {
      citation += ` Available at: ${source.url}`;
    }

    return citation;
  }

  /**
   * Format citation in MLA style
   * Authors. "Title." Publisher/Journal, Year, Pages. DOI/URL.
   */
  private formatMLA(source: Source): string {
    const authors = this.formatAuthors(source.authors, 'MLA');
    const year = source.publicationYear || new Date().getFullYear();
    const title = source.title;

    let citation = `${authors}. "${title}."`;

    if (source.journal) {
      citation += ` ${source.journal},`;
      if (source.volume) {
        citation += ` vol. ${source.volume}`;
        if (source.issue) {
          citation += `, no. ${source.issue}`;
        }
      }
      citation += `, ${year}`;
      if (source.pages) {
        citation += `, pp. ${source.pages}`;
      }
      citation += '.';
    } else if (source.publisher) {
      citation += ` ${source.publisher}, ${year}.`;
    }

    if (source.url) {
      citation += ` ${source.url}.`;
    }

    return citation;
  }

  /**
   * Format citation in Chicago style (Notes and Bibliography)
   */
  private formatChicago(source: Source): string {
    const authors = this.formatAuthors(source.authors, 'Chicago');
    const year = source.publicationYear || new Date().getFullYear();
    const title = source.title;

    let citation = `${authors}. "${title}."`;

    if (source.journal) {
      citation += ` ${source.journal}`;
      if (source.volume) {
        citation += ` ${source.volume}`;
        if (source.issue) {
          citation += `, no. ${source.issue}`;
        }
      }
      citation += ` (${year})`;
      if (source.pages) {
        citation += `: ${source.pages}`;
      }
      citation += '.';
    } else if (source.publisher) {
      citation += ` ${source.publisher}, ${year}.`;
    }

    if (source.doi) {
      citation += ` https://doi.org/${source.doi}`;
    } else if (source.url) {
      citation += ` ${source.url}`;
    }

    return citation;
  }

  /**
   * Format author names for different citation styles
   */
  private formatAuthors(authors: string[], style: CitationFormat): string {
    if (!authors || authors.length === 0) {
      return 'Anonymous';
    }

    switch (style) {
      case 'APA':
      case 'Harvard':
        if (authors.length === 1) {
          return authors[0];
        } else if (authors.length === 2) {
          return `${authors[0]} & ${authors[1]}`;
        } else {
          return `${authors[0]} et al.`;
        }

      case 'MLA':
        if (authors.length === 1) {
          return authors[0];
        } else if (authors.length === 2) {
          return `${authors[0]} and ${authors[1]}`;
        } else if (authors.length === 3) {
          return `${authors[0]}, ${authors[1]}, and ${authors[2]}`;
        } else {
          return `${authors[0]} et al.`;
        }

      case 'Chicago':
        if (authors.length === 1) {
          return authors[0];
        } else if (authors.length === 2) {
          return `${authors[0]} and ${authors[1]}`;
        } else {
          return `${authors[0]} et al.`;
        }

      default:
        return authors[0];
    }
  }

  /**
   * Generate bibliography from multiple sources
   */
  generateBibliography(sources: Source[], format: CitationFormat): string {
    const sortedSources = [...sources].sort((a, b) => {
      const authorA = a.authors[0] || '';
      const authorB = b.authors[0] || '';
      return authorA.localeCompare(authorB);
    });

    const citations = sortedSources.map((source) => this.getFullCitation(source, format));

    return citations.join('\n\n');
  }

  /**
   * Store citation in database
   */
  async storeCitation(
    assignmentId: string,
    generationId: string,
    sourceId: string,
    format: CitationFormat,
    source: Source
  ): Promise<void> {
    const formatted = this.formatCitation(source, format);

    try {
      await supabase.from('assignment_citations').insert([
        {
          assignment_id: assignmentId,
          generation_id: generationId,
          source_id: sourceId,
          citation_format: format,
          formatted_citation: formatted.fullCitation,
          in_text_citation: formatted.inText,
          usage_context: source.title,
        },
      ]);
    } catch (error) {
      console.error('Error storing citation:', error);
    }
  }

  /**
   * Get all citations for an assignment
   */
  async getCitations(assignmentId: string, format: CitationFormat): Promise<string[]> {
    try {
      const { data } = await supabase
        .from('assignment_citations')
        .select('formatted_citation')
        .eq('assignment_id', assignmentId)
        .eq('citation_format', format);

      return (data || []).map((c: any) => c.formatted_citation);
    } catch (error) {
      console.error('Error fetching citations:', error);
      return [];
    }
  }

  /**
   * Validate citation format
   */
  validateCitation(citation: string, format: CitationFormat): boolean {
    const patterns: Record<CitationFormat, RegExp> = {
      APA: /^.+\(\d{4}\)\..+[\.]|https?:\/\/.+$/,
      Harvard: /^.+,\s*\d{4}\..+[\.]|Available at:.+$/,
      MLA: /^.+\..+vol\..+,\s*\d{4}.+[\.]|.+\.$/,
      Chicago: /^.+\..+[\(].+[\)].+[\.]|https?:\/\/.+$/,
    };

    return patterns[format]?.test(citation) || false;
  }

  /**
   * Convert citation between formats
   */
  convertCitation(source: Source, fromFormat: CitationFormat, toFormat: CitationFormat): FormattedCitation {
    // Parse existing citation to source object if needed
    return this.formatCitation(source, toFormat);
  }
}

export function createCitationManager(): CitationManager {
  return new CitationManager();
}
