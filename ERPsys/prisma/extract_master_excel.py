import json
import os
import sys
import openpyxl

SOURCE_DIR = sys.argv[1] if len(sys.argv) > 1 else r"D:\ERP sys"

def clean(val):
    return str(val).strip() if val is not None else ""

def to_num(val, default=0.0):
    if val is None or val == "":
        return default
    try:
        return float(str(val).replace(",", "").strip())
    except ValueError:
        return default

def extract():
    sup_path = os.path.join(SOURCE_DIR, "Suppliers-Master.xlsx")
    con_path = os.path.join(SOURCE_DIR, "Contractors-Master.xlsx")

    data = {
        "taxonomy": [],
        "suppliers": [],
        "supplierItems": [],
        "contractors": [],
        "contractorRates": [],
    }

    if os.path.exists(sup_path):
        wb = openpyxl.load_workbook(sup_path, read_only=True, data_only=True)
        if "00_Master_Taxonomy" in wb.sheetnames:
            ws = wb["00_Master_Taxonomy"]
            for i, r in enumerate(ws.iter_rows(values_only=True), 1):
                if i <= 2 or not r or not clean(r[0]):
                    continue
                data["taxonomy"].append({
                    "l1Code": clean(r[0]),
                    "l1Name": clean(r[1]),
                    "l2Code": clean(r[2]),
                    "l2Name": clean(r[3]),
                    "notes": clean(r[4]) if len(r) > 4 else "",
                })

        if "01_Suppliers" in wb.sheetnames:
            ws = wb["01_Suppliers"]
            for i, r in enumerate(ws.iter_rows(values_only=True), 1):
                if i <= 2 or not r or not clean(r[0]):
                    continue
                data["suppliers"].append({
                    "code": clean(r[0]),
                    "name": clean(r[1]),
                    "tradeName": clean(r[2]),
                    "category": clean(r[3]),
                    "subCategory": clean(r[4]),
                    "city": clean(r[5]),
                    "region": clean(r[6]),
                    "contactPerson": clean(r[7]) if len(r) > 7 else "",
                })

        if "02_Supplier_Items" in wb.sheetnames:
            ws = wb["02_Supplier_Items"]
            headers = []
            for i, r in enumerate(ws.iter_rows(values_only=True), 1):
                if i == 1:
                    continue
                if i == 2:
                    headers = [clean(c).lower() for c in r]
                    continue
                if not r or not clean(r[0]):
                    continue
                # Flexible mapping for 02_Supplier_Items
                row_dict = {headers[idx]: r[idx] for idx in range(min(len(headers), len(r)))}
                unit_val = clean(row_dict.get("unit") or row_dict.get("الوحدة") or (r[8] if len(r) > 8 else "وحدة")) or "وحدة"
                price_val = to_num(row_dict.get("unit price (sar)") or row_dict.get("price") or row_dict.get("السعر") or (r[9] if len(r) > 9 else 0))
                data["supplierItems"].append({
                    "recordId": clean(r[0]),
                    "supplierCode": clean(r[1]),
                    "itemCode": clean(r[2]),
                    "itemName": clean(r[3]),
                    "category": clean(r[4]),
                    "subCategory": clean(r[5]),
                    "brand": clean(r[6]) or "عام",
                    "model": clean(r[7]),
                    "unit": unit_val,
                    "unitPrice": price_val,
                })
        wb.close()

    if os.path.exists(con_path):
        wb = openpyxl.load_workbook(con_path, read_only=True, data_only=True)
        if "01_Contractors" in wb.sheetnames:
            ws = wb["01_Contractors"]
            for i, r in enumerate(ws.iter_rows(values_only=True), 1):
                if i <= 2 or not r or not clean(r[0]):
                    continue
                data["contractors"].append({
                    "code": clean(r[0]),
                    "name": clean(r[1]),
                    "tradeName": clean(r[2]),
                    "specialty": clean(r[3]),
                    "laborCount": int(to_num(r[4], 0)),
                    "techCount": int(to_num(r[5], 0)),
                    "supervisorCount": int(to_num(r[6], 0)),
                })

        if "02_Contractor_Rates" in wb.sheetnames:
            ws = wb["02_Contractor_Rates"]
            for i, r in enumerate(ws.iter_rows(values_only=True), 1):
                if i <= 2 or not r or not clean(r[0]):
                    continue
                data["contractorRates"].append({
                    "rateCode": clean(r[0]),
                    "contractorCode": clean(r[1]),
                    "contractorName": clean(r[2]),
                    "specialty": clean(r[3]),
                    "activityDescription": clean(r[4]),
                    "unit": clean(r[5]) or "م2",
                    "unitRate": to_num(r[6], 0),
                    "dailyProductionRate": clean(r[7]) if len(r) > 7 else "",
                })
        wb.close()

    print(json.dumps(data, ensure_ascii=False))

if __name__ == "__main__":
    extract()
