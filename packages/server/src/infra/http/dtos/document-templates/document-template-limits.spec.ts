import {
  DEFAULT_DOCUMENT_MAX_FILES,
  DOCUMENT_KEY_PATTERN,
  MAX_DOCUMENT_INSTRUCTION_LENGTH,
  MAX_DOCUMENT_KEY_LENGTH,
  MAX_DOCUMENT_LABEL_LENGTH,
  MAX_DOCUMENT_MAX_FILES,
  MAX_TEMPLATE_DOCUMENTS,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATES_PAGE,
  MAX_TEMPLATES_PER_PAGE,
  MIN_DOCUMENT_MAX_FILES,
} from '@rh/contracts';
import {
  MAX_TEMPLATES_PAGE as DOMAIN_MAX_PAGE,
  MAX_TEMPLATES_PER_PAGE as DOMAIN_MAX_PER_PAGE,
} from '../../../../domain/document-templates/application/services/list-document-templates.service';
import * as domain from '../../../../domain/document-templates/enterprise/entities/document-template';
import {
  DOCUMENT_KEY_PATTERN as DOMAIN_KEY_PATTERN,
  MAX_DOCUMENT_KEY_LENGTH as DOMAIN_MAX_KEY,
} from '../../../../domain/shared/enterprise/value-objects/document-key';

// O domínio não importa o `@rh/contracts`: os limites ficam escritos nos
// dois. Este teste falha se um mudar sem o outro.
describe('limites de template: contrato e domínio', () => {
  it('são os mesmos', () => {
    expect({
      MAX_TEMPLATE_NAME_LENGTH,
      MAX_TEMPLATE_DOCUMENTS,
      MAX_DOCUMENT_LABEL_LENGTH,
      MAX_DOCUMENT_INSTRUCTION_LENGTH,
      MIN_DOCUMENT_MAX_FILES,
      MAX_DOCUMENT_MAX_FILES,
      DEFAULT_DOCUMENT_MAX_FILES,
      MAX_DOCUMENT_KEY_LENGTH,
      MAX_TEMPLATES_PAGE,
      MAX_TEMPLATES_PER_PAGE,
    }).toEqual({
      MAX_TEMPLATE_NAME_LENGTH: domain.MAX_TEMPLATE_NAME_LENGTH,
      MAX_TEMPLATE_DOCUMENTS: domain.MAX_TEMPLATE_DOCUMENTS,
      MAX_DOCUMENT_LABEL_LENGTH: domain.MAX_DOCUMENT_LABEL_LENGTH,
      MAX_DOCUMENT_INSTRUCTION_LENGTH: domain.MAX_DOCUMENT_INSTRUCTION_LENGTH,
      MIN_DOCUMENT_MAX_FILES: domain.MIN_DOCUMENT_MAX_FILES,
      MAX_DOCUMENT_MAX_FILES: domain.MAX_DOCUMENT_MAX_FILES,
      DEFAULT_DOCUMENT_MAX_FILES: domain.DEFAULT_DOCUMENT_MAX_FILES,
      MAX_DOCUMENT_KEY_LENGTH: DOMAIN_MAX_KEY,
      MAX_TEMPLATES_PAGE: DOMAIN_MAX_PAGE,
      MAX_TEMPLATES_PER_PAGE: DOMAIN_MAX_PER_PAGE,
    });
  });

  it('o formato da chave é o mesmo', () => {
    expect(DOCUMENT_KEY_PATTERN.source).toBe(DOMAIN_KEY_PATTERN.source);
    expect(DOCUMENT_KEY_PATTERN.flags).toBe(DOMAIN_KEY_PATTERN.flags);
  });
});
