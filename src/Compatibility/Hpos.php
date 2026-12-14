<?php
/**
 * HPOS (High-Performance Order Storage) compatibility declaration.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Compatibility;
use Automattic\WooCommerce\Utilities\FeaturesUtil;
defined( 'ABSPATH' ) || exit;
final class Hpos {
	private string $plugin_file;
	public function __construct( string $plugin_file ) {
		$this->plugin_file = $plugin_file;
	}
	public function register(): void {
		add_action( 'before_woocommerce_init', [ $this, 'declare_compatibility' ] );
	}
	public function declare_compatibility(): void {
		if ( ! class_exists( FeaturesUtil::class ) ) {
			return;
		}
		FeaturesUtil::declare_compatibility(
			'custom_order_tables',
			$this->plugin_file,
			true
		);
	}
}
