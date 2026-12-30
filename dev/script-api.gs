const SHEETS = {
  synthese: "API_Synthese",
  positions: "API_Positions",
  sortiesPosition: "API_Sortie_position",
  historique: "API_Historique",
  graph: "API_Graph",
  cashflow: "API_CashFlow"
};

function doGet(e) {
  const secret = PropertiesService.getScriptProperties().getProperty('API_secret');
  const key = e && e.parameter ? e.parameter.cle : null;

  if (!secret || key !== secret) {
    return ContentService
      .createTextOutput(JSON.stringify({ erreur: true, message: 'Accès refusé' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    const result = {
      derniereMiseAJour: new Date().toISOString(),
      synthese: getSheetData(spreadsheet, SHEETS.synthese),
      positions: getSheetData(spreadsheet, SHEETS.positions),
      sortiesPosition: getSheetData(spreadsheet,SHEETS.sortiesPosition),
      historique: getSheetData(spreadsheet, SHEETS.historique),
      graph: getSheetData(spreadsheet, SHEETS.graph),
      cashflow: getSheetData(spreadsheet, SHEETS.cashflow)
    };

    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(
        JSON.stringify({
          erreur: true,
          message: error.message
        })
      )
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getSheetData(spreadsheet, sheetName) {
  const sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    throw new Error("Onglet introuvable : " + sheetName);
  }

  const values = sheet.getDataRange().getValues();

  if (values.length < 2) {
    return [];
  }

  const headers = values[0].map(function(header) {
    return String(header).trim();
  });

  return values
    .slice(1)
    .filter(function(row) {
      return row.some(function(cell) {
        return cell !== "";
      });
    })
    .map(function(row) {
      const item = {};

      headers.forEach(function(header, index) {
        let value = row[index];

        if (value instanceof Date) {
          value = Utilities.formatDate(
            value,
            Session.getScriptTimeZone(),
            "yyyy-MM-dd"
          );
        }

        item[header] = value;
      });

      return item;
    });
}