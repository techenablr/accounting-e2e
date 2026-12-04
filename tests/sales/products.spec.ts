import { test, expect } from '../../src/fixtures/test';
import { createProduct } from '../../src/api/sales';
import { uid } from '../../src/data/unique';
import { ProductsPage } from '../../src/pages/sales.pages';

test.describe('Sales — products & services', () => {
  test('create a product with a unit price', { tag: '@critical' }, async ({ appPage }) => {
    const products = new ProductsPage(appPage);
    const name = `Consultation ${uid(5)}`;

    await products.goto();
    await products.create({ name, unitPrice: 75_000 });

    await products.expectToast('Produit créé avec succès');
    await expect(products.row(name)).toContainText(/75[\s\u00a0\u202f]?000/);
  });

  test('create a product with VAT', async ({ appPage }) => {
    const products = new ProductsPage(appPage);
    const name = `Formation ${uid(5)}`;

    await products.goto();
    await products.create({ name, unitPrice: 100_000, tva: 'TVA (18%)' });

    await products.expectToast('Produit créé avec succès');
    await expect(products.row(name)).toBeVisible();
  });

  test('search filters the product list', async ({ appPage, api }) => {
    const keep = await createProduct(api, { name: `Audit ${uid(6)}` });
    const other = await createProduct(api, { name: `Maintenance ${uid(6)}` });
    const products = new ProductsPage(appPage);

    await products.goto();
    await products.search.fill(keep.name);

    await expect(products.row(keep.name)).toBeVisible();
    await expect(products.row(other.name)).toBeHidden();
  });

  test('edit a product price', async ({ appPage, api }) => {
    const product = await createProduct(api, { unitPrice: 10_000 });
    const products = new ProductsPage(appPage);

    await products.goto();
    await products.search.fill(product.name);
    await products.row(product.name).click();
    await appPage.getByRole('spinbutton', { name: 'Prix unitaire' }).fill('12500');
    await appPage.getByRole('button', { name: 'Sauvegarder' }).last().click();

    await expect(products.row(product.name)).toContainText(/12[\s\u00a0\u202f]?500/);
  });
});
