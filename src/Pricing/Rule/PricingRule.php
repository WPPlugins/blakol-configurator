<?php
/**
 * Contract for a single free pricing mode.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing\Rule;
defined( 'ABSPATH' ) || exit;
interface PricingRule {
	public function mode(): string;
	public function calculate( float $unit_amount, float $base_price, int $quantity ): float;
}
