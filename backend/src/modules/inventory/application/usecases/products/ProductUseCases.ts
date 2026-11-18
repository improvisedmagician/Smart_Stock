export class DeleteProductUseCase {
  constructor(private productRepo: any) {}
  async execute(id: string) {
    const product = await this.productRepo.findById(id);
    if (!product) throw new Error('Produto não encontrado');
    await this.productRepo.delete(id);
  }
}
