import os
import sys
import time

for k in ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY', 'all_proxy']:
    os.environ.pop(k, None)

from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("E2E_BASE_URL", "http://127.0.0.1:5173")
CHROME_PATH = os.environ.get("CHROME_PATH", r"C:\Program Files\Google\Chrome\Application\chrome.exe")


def run_e2e():
    results = []
    launch_kwargs = {
        "headless": True,
        "args": ["--no-sandbox", "--disable-gpu", "--no-proxy-server", "--window-size=1366,820"],
    }
    if os.path.exists(CHROME_PATH):
        launch_kwargs["executable_path"] = CHROME_PATH

    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kwargs)
        context = browser.new_context(viewport={"width": 1366, "height": 820})
        page = context.new_page()

        # 1. Login como Gerente
        page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded", timeout=30000)
        page.wait_for_selector('input[type="email"]', timeout=15000)
        page.fill('input[type="email"]', "admin@smartstock.com")
        page.fill('input[type="password"]', "admin123")
        page.click('button[type="submit"]')
        page.wait_for_url("**/dashboard", timeout=20000)
        page.wait_for_load_state("networkidle")
        assert page.locator("h1:has-text('Dashboard')").is_visible(), "Dashboard title not visible"
        results.append("PASS [E2E-01] Login Gerente + Dashboard Executivo")

        # 2. Entrada de Mercadorias (Localizacao + Checkbox Nao Perecivel)
        page.goto(f"{BASE_URL}/inbound", wait_until="networkidle", timeout=20000)
        assert page.locator('select[name="locationId"]').is_visible(), "Location selector missing on /inbound"
        assert page.locator('text=Não perecível (sem validade)').is_visible(), "Non-perishable checkbox missing"
        loc_count = page.locator('select[name="locationId"] option').count()
        assert loc_count > 1, f"Expected locations loaded from Supabase, got {loc_count} options"
        results.append(f"PASS [E2E-02] Entrada (/inbound): Localizacao ({loc_count - 1} opcoes) + Nao Perecivel")

        # 3. Expedicao FEFO (Cliente + Transportadora + Preview FEFO)
        page.goto(f"{BASE_URL}/outbound", wait_until="networkidle", timeout=20000)
        selects = page.locator("select")
        assert selects.count() >= 3, f"Expected Product, Client, and Carrier selects, found {selects.count()}"
        client_opts = selects.nth(1).locator("option").count()
        carrier_opts = selects.nth(2).locator("option").count()
        assert client_opts > 1, "Clients not loaded on /outbound"
        assert carrier_opts > 1, "Carriers not loaded on /outbound"

        # Preview FEFO em um produto com saldo disponivel
        prod_opts = selects.nth(0).locator("option").all()
        fefo_ok = False
        for opt in prod_opts[1:12]:
            val = opt.get_attribute("value")
            if not val:
                continue
            selects.nth(0).select_option(val)
            time.sleep(0.6)
            stock_el = page.locator("span.text-emerald-700").first
            if stock_el.count() == 0:
                continue
            digits = "".join(ch for ch in stock_el.inner_text().split()[0] if ch.isdigit())
            if digits and int(digits) >= 1:
                page.fill('input[type="number"]', "1")
                page.click('button:has-text("Calcular FEFO")')
                page.wait_for_selector('text=Lotes Selecionados para Expedição', timeout=10000)
                fefo_ok = True
                break
        assert fefo_ok, "Could not calculate FEFO allocation on /outbound"
        results.append(f"PASS [E2E-03] Expedicao FEFO (/outbound): Clientes ({client_opts - 1}), Transportadoras ({carrier_opts - 1}) + Preview FEFO")

        # 4. Rastreabilidade de Lotes
        page.goto(f"{BASE_URL}/batches", wait_until="networkidle", timeout=20000)
        assert page.locator("h1:has-text('Rastreabilidade de Lotes')").is_visible()
        results.append("PASS [E2E-04] Rastreabilidade de Lotes (/batches)")

        # 5. Auditoria em Tempo Real (3s)
        page.goto(f"{BASE_URL}/audit", wait_until="networkidle", timeout=20000)
        assert page.locator('button:has-text("Tempo Real (3s)")').is_visible(), "Real-time toggle missing on /audit"
        assert page.locator("tbody tr").count() > 0, "Audit log table empty"
        results.append("PASS [E2E-05] Auditoria (/audit) com modo Tempo Real (3s) ativo")

        browser.close()

    for line in results:
        print(line)
    print(f"E2E_SUMMARY: {len(results)}/{len(results)} passed")


if __name__ == "__main__":
    try:
        run_e2e()
    except Exception as exc:
        print(f"E2E_FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
