<?php
/**
 * Contract for a pricing rule that needs more than a unit amount.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing\Rule;
use Blakol\Configurator\Pricing\PricingContext;
defined( 'ABSPATH' ) || exit;
interface ContextualRule {
	public function mode(): string;
	public function contribute( array $pricing, $value, PricingContext $context ): float;
}
