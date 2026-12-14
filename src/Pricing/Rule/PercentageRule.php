<?php
/**
 * A surcharge as a percentage of the product's base price.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing\Rule;
defined( 'ABSPATH' ) || exit;
final class PercentageRule implements PricingRule {
	public function mode(): string {
		return 'percentage';
	}
	public function calculate( float $unit_amount, float $base_price, int $quantity ): float {
		unset( $quantity );
		return $base_price * ( $unit_amount / 100 );
	}
}
