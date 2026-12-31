import { PartialType } from '@nestjs/swagger';
import { CreateProductDto } from './create-product.dto';

/** Leave out what does not change. */
export class UpdateProductDto extends PartialType(CreateProductDto) {
  // No default: leaving it out must not switch the product back on
  active?: boolean = undefined;
}
